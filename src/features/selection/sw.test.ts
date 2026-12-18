// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OFFLINE_MAX_AGE_MS } from "./stage-cache";

/**
 * public/sw.js (T-107 · AC-4.2.5-02) gerçek dosyasıyla, sahte `self` ve `caches` üzerinde çalışır.
 * SW sayfayı kendi başına yazmaz; yalnızca `warm` mesajındaki adresleri ve sunum sayfasının
 * istediği /_next/static dosyalarını yazar.
 */

const ORIGIN = "https://marketplace.test";
const VERSION = "abc123";
const ID = "0b9f3c2e-6a4d-4e1f-9a7b-2c3d4e5f6a7b";
const A = "a0000000-0000-4000-8000-000000000001";
const B = "b0000000-0000-4000-8000-000000000002";
const PRESENT = `${ORIGIN}/review/selections/${ID}/present`;
const PRESENTER = `${ORIGIN}/review/selections/${ID}/presenter`;
const CHUNK = `${ORIGIN}/_next/static/chunks/app-1a2b3c.js`;
const USER_A = `presentation-sw:${VERSION}:user:${A}`;
const USER_B = `presentation-sw:${VERSION}:user:${B}`;
const STATIC = `presentation-sw:${VERSION}:static`;
const COVERS_A = `presentation:${A}:${ID}`;
const SOURCE = readFileSync(path.resolve(import.meta.dirname, "../../../public/sw.js"), "utf8");

type Listener = (event: never) => void;

function fake_caches() {
  const stores = new Map<string, Map<string, Response>>();
  const key = (r: Request | string) => (typeof r === "string" ? new URL(r, ORIGIN).href : r.url);
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    return {
      put: async (r: Request | string, response: Response) => void store.set(key(r), response),
      match: async (r: Request | string) => store.get(key(r))?.clone(),
      delete: async (r: Request | string) => store.delete(key(r)),
    };
  };
  return {
    stores,
    api: {
      open,
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
    },
  };
}

let listeners: Map<string, Listener>;
let caches: ReturnType<typeof fake_caches>;
let network: ReturnType<typeof vi.fn<(...args: unknown[]) => Promise<Response>>>;
let now: number;
let client_urls: Map<string, string>;

function load(sw_url = `${ORIGIN}/sw.js?v=${VERSION}&ttl=${OFFLINE_MAX_AGE_MS}`) {
  listeners = new Map();
  caches = fake_caches();
  client_urls = new Map();
  network = vi.fn(async (): Promise<Response> => new Response("ağ", { status: 200 }));
  now = Date.parse("2026-12-16T09:00:00Z");
  const self = {
    location: new URL(sw_url),
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
    skipWaiting: vi.fn(async () => {}),
    clients: {
      claim: vi.fn(async () => {}),
      get: async (id: string) => (client_urls.has(id) ? { url: client_urls.get(id) } : undefined),
    },
  };
  vm.runInNewContext(SOURCE, {
    self,
    caches: caches.api,
    fetch: (...args: unknown[]) => network(...args),
    Request,
    Response,
    Headers,
    URL,
    Date: { now: () => now },
    setTimeout: (...args: Parameters<typeof setTimeout>) => setTimeout(...args),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
  });
}

/** fetch olayını tetikler; `respondWith` çağrılmadıysa `responded` boştur (tarayıcıya bırakıldı). */
function fire(url: string, init: RequestInit & { navigate?: boolean; client?: string } = {}) {
  const { navigate: is_navigate, client, ...rest } = init;
  const request = new Request(url, rest);
  if (is_navigate) Object.defineProperty(request, "mode", { value: "navigate" });
  let responded: Promise<Response> | undefined;
  const waits: Promise<unknown>[] = [];
  listeners.get("fetch")!({
    request,
    clientId: client ?? "",
    respondWith: (p: Promise<Response>) => void (responded = Promise.resolve(p)),
    waitUntil: (p: Promise<unknown>) => void waits.push(p),
  } as never);
  return { responded, done: Promise.all(waits) };
}

async function dispatch(url: string, init: Parameters<typeof fire>[1] = {}) {
  const { responded, done } = fire(url, init);
  const response = responded ? await responded.catch((e: unknown) => e) : undefined;
  await done.catch(() => undefined);
  return response;
}

const navigate = (url: string) => dispatch(url, { navigate: true });
const text = async (r: unknown) => (r as Response).text();
const offline = () => network.mockRejectedValue(new TypeError("Failed to fetch"));
const names = () => [...caches.stores.keys()].sort();
const urls_in = (name: string) => [...(caches.stores.get(name)?.keys() ?? [])];
// vm bağlamındaki hata başka bir realm'in TypeError'ı: sınıf yerine adıyla bakılır.
const network_error = (r: unknown) => (r as Error)?.name === "TypeError";

async function message(data: unknown) {
  const waits: Promise<unknown>[] = [];
  listeners.get("message")!({ data, waitUntil: (p: Promise<unknown>) => waits.push(p) } as never);
  await Promise.all(waits);
}

/** Bileşenin yayındaki seçkide gönderdiği mesaj; ağdan gelen sayfa `body` ile yazılır. */
async function warm(viewer = A, urls = [PRESENT, CHUNK], body = "kopya") {
  network.mockImplementation(async () => new Response(body, { status: 200 }));
  await message({ type: "warm", viewer, urls });
  network.mockReset().mockImplementation(async () => new Response("ağ", { status: 200 }));
}

async function put_copy(name: string, url: string, cached_at: number) {
  const cache = await caches.api.open(name);
  await cache.put(url, new Response("eski", { headers: { "x-cached-at": String(cached_at) } }));
}

beforeEach(() => load());
afterEach(() => vi.useRealTimers());

describe("yakalanan istekler", () => {
  it("yalnızca iki sunum sayfası ve /_next/static yakalanır", async () => {
    expect(await navigate(PRESENT)).toBeInstanceOf(Response);
    expect(await navigate(PRESENTER)).toBeInstanceOf(Response);
    expect(await dispatch(CHUNK)).toBeInstanceOf(Response);
  });

  it("warm sayfayı x-presentation-warm başlığıyla ister; depodaki kopyada imzalı adres ya da token kalmaz", async () => {
    const SIGNED = "https://proje.supabase.co/storage/v1/object/sign/covers/a.webp?token=eyJabc";
    // Sunucu gibi davranan sahte ağ: başlık varsa kapak adresi yok.
    network.mockImplementation(
      async (_url: unknown, init?: unknown) =>
        new Response(
          (init as { headers?: Record<string, string> } | undefined)?.headers?.[
            "x-presentation-warm"
          ] === "1"
            ? '"cover_url":null'
            : SIGNED,
        ),
    );
    await message({ type: "warm", viewer: A, urls: [PRESENT] });
    network.mockReset();
    const stored = await Promise.all(
      names().flatMap((name) => [...caches.stores.get(name)!.values()].map((r) => r.text())),
    );
    expect(stored).toContain('"cover_url":null');
    expect(stored.join("\n")).not.toMatch(/token=|object\/sign/);
  });

  it.each([
    ["imzalı adres", "https://proje.supabase.co/storage/v1/object/sign/c/a.webp"],
    ["token parametresi", "https://x.test/a.webp?w=1&token=eyJabc"],
  ])("sunucu başlığı yok saysa bile kopyada %s varsa kopya hiç yazılmaz", async (_name, leak) => {
    await warm(A, [PRESENT], `{"cover_url":"${leak}"}`);
    expect(urls_in(USER_A)).toEqual([]);
  });

  it.each([
    ["seçki detayı", `${ORIGIN}/review/selections/${ID}`],
    ["inceleme", `${ORIGIN}/review`],
    ["vitrin", `${ORIGIN}/showcase/urun`],
    ["sorgu dizgili sunum adresi", `${PRESENT}?x=1`],
    ["uuid olmayan kimlik", `${ORIGIN}/review/selections/abc/present`],
    ["alt yol", `${PRESENT}/x`],
    ["başka origin", `https://proje.supabase.co/review/selections/${ID}/present`],
  ])("başka sayfa yakalanmaz: %s", async (_name, url) => {
    expect(await navigate(url)).toBeUndefined();
    expect(names()).toEqual([]);
  });

  it("sunum adresine RSC isteği, server action POST'u ve Supabase isteği yakalanmaz", async () => {
    expect(await dispatch(PRESENT, { headers: { RSC: "1" } })).toBeUndefined();
    expect(await dispatch(PRESENT, { method: "POST", body: "x" })).toBeUndefined();
    expect(await dispatch("https://proje.supabase.co/rest/v1/x")).toBeUndefined();
    expect(
      await dispatch("https://proje.supabase.co/storage/v1/object/sign/k.webp"),
    ).toBeUndefined();
    expect(names()).toEqual([]);
  });
});

describe("yazma yalnızca warm mesajıyla", () => {
  it("internet varken sayfa her zaman ağdan gelir; SW sayfayı kendi başına yazmaz", async () => {
    network.mockResolvedValueOnce(new Response("v1")).mockResolvedValueOnce(new Response("v2"));
    expect(await text(await navigate(PRESENT))).toBe("v1");
    expect(await text(await navigate(PRESENT))).toBe("v2");
    expect(names()).toEqual([]);
  });

  it("warm sayfayı kullanıcının önbelleğine yazılma zamanıyla, chunk'ı sürümlü static önbelleğe yazar", async () => {
    await warm();
    expect(names()).toEqual([STATIC, USER_A].sort());
    expect(urls_in(USER_A)).toEqual([PRESENT]);
    expect(urls_in(STATIC)).toEqual([CHUNK]);
    const copy = caches.stores.get(USER_A)!.get(PRESENT)!;
    expect(copy.headers.get("x-cached-at")).toBe(String(now));
  });

  it.each([
    ["seçki detayı", `${ORIGIN}/review/selections/${ID}`],
    ["sorgu dizgili sunum adresi", `${PRESENT}?x=1`],
    ["API", `${ORIGIN}/api/x`],
    ["Supabase", "https://proje.supabase.co/rest/v1/x"],
    ["başka origin static", "https://cdn.test/_next/static/x.js"],
  ])("warm kurala uymayan adresi istemez ve yazmaz: %s", async (_name, url) => {
    const seen = vi.fn(async () => new Response("x"));
    network.mockImplementation(seen);
    await message({ type: "warm", viewer: A, urls: [url] });
    expect(seen).not.toHaveBeenCalled();
    expect(names()).toEqual([]);
  });

  it("geçersiz kullanıcı kimliği ya da başka mesaj türü yok sayılır", async () => {
    await message({ type: "warm", viewer: "../x", urls: [PRESENT] });
    await message({ type: "cache", viewer: A, urls: [PRESENT] });
    await message(null);
    expect(network).not.toHaveBeenCalled();
    expect(names()).toEqual([]);
  });

  it("warm'da 200 dışı yanıt yazılmaz; 403 ise eski kopya da silinir", async () => {
    await put_copy(USER_A, PRESENT, now);
    network.mockResolvedValue(new Response("yasak", { status: 403 }));
    await message({ type: "warm", viewer: A, urls: [PRESENT] });
    expect(urls_in(USER_A)).toEqual([]);
  });

  it("kullanıcı değişince başkasının sayfa kopyaları silinir", async () => {
    await warm(A);
    await warm(B);
    expect(names()).toEqual([STATIC, USER_B].sort());
  });
});

describe("ağ yokken kopya (8 saat, tek kullanıcı)", () => {
  it("ağ hata verirse geçerli kopya servis edilir", async () => {
    await warm();
    offline();
    expect(await text(await navigate(PRESENT))).toBe("kopya");
  });

  it("kopya yoksa ağ hatası olduğu gibi kalır", async () => {
    offline();
    expect(network_error(await navigate(PRESENTER))).toBe(true);
  });

  it("tam 8 saatlik kopya servis edilir, 1 ms fazlası edilmez ve kapaklarıyla silinir", async () => {
    await warm();
    await caches.api.open(COVERS_A);
    offline();
    now += OFFLINE_MAX_AGE_MS;
    expect(await text(await navigate(PRESENT))).toBe("kopya");
    now += 1;
    expect(network_error(await navigate(PRESENT))).toBe(true);
    expect(urls_in(USER_A)).toEqual([]);
    expect(names()).not.toContain(COVERS_A);
  });

  it("ömür kayıt adresinde yoksa kopya hiç servis edilmez", async () => {
    load(`${ORIGIN}/sw.js?v=${VERSION}`);
    await warm();
    offline();
    expect(network_error(await navigate(PRESENT))).toBe(true);
  });

  it("önbellekte iki kullanıcının izi varsa hiçbirininki servis edilmez", async () => {
    await put_copy(USER_A, PRESENT, now);
    await put_copy(USER_B, PRESENT, now);
    offline();
    expect(network_error(await navigate(PRESENT))).toBe(true);
  });

  it("internet varken 500 dönerse kopyaya düşülmez, 500 gösterilir", async () => {
    await warm();
    network.mockResolvedValue(new Response("hata", { status: 500 }));
    expect(((await navigate(PRESENT)) as Response).status).toBe(500);
    expect(urls_in(USER_A)).toEqual([PRESENT]);
  });
});

describe("yavaş yanıt veren sunucu", () => {
  it("geçerli kopya varken bile kopyaya geçilmez: yanıt gelene kadar ağ beklenir", async () => {
    await warm();
    vi.useFakeTimers();
    let answer: (r: Response) => void = () => {};
    network.mockImplementation(() => new Promise<Response>((resolve) => (answer = resolve)));
    const { responded } = fire(PRESENT, { navigate: true });
    let settled = false;
    void responded!.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(settled).toBe(false);
    answer(new Response("geç gelen"));
    expect(await text(await responded)).toBe("geç gelen");
  });
});

describe("silme tetikleyicileri", () => {
  async function seed() {
    await warm();
    await caches.api.open(COVERS_A);
    await caches.api.open("baska-onbellek");
  }

  it("sayfa isteği yönlendirilirse (→ /login) tüm sunum önbellekleri ve kapaklar silinir", async () => {
    await seed();
    network.mockResolvedValue(
      new Response(null, { status: 307, headers: { location: `${ORIGIN}/login` } }),
    );
    expect(((await navigate(PRESENT)) as Response).status).toBe(307);
    expect(names()).toEqual(["baska-onbellek"]);
  });

  it.each([401, 403, 404])("%i dönen sayfanın kopyası silinir", async (status) => {
    await seed();
    network.mockResolvedValue(new Response("", { status }));
    await navigate(PRESENT);
    expect(urls_in(USER_A)).toEqual([]);
    expect(names()).toContain(COVERS_A);
  });

  it.each([
    ["sayfa", { navigate: true }],
    ["RSC", { headers: { RSC: "1" } }],
    ["giriş formu", { method: "POST", body: "x" }],
  ])("/login isteği (%s) yakalanmaz ama her şeyi siler", async (_name, init) => {
    await seed();
    expect(await dispatch(`${ORIGIN}/login?next=%2Freview`, init)).toBeUndefined();
    expect(names()).toEqual(["baska-onbellek"]);
  });

  it("activate başka sürümün önbelleklerini siler, bu sürümü ve kapakları bırakır", async () => {
    await seed();
    await caches.api.open(`presentation-sw:eski:user:${A}`);
    await caches.api.open("presentation-sw:eski:static");
    const waits: Promise<unknown>[] = [];
    listeners.get("activate")!({ waitUntil: (p: Promise<unknown>) => waits.push(p) } as never);
    await Promise.all(waits);
    expect(names()).toEqual([COVERS_A, STATIC, USER_A, "baska-onbellek"].sort());
  });
});

describe("/_next/static", () => {
  it("sunum sayfası istiyorsa önce önbellek; yoksa ağdan alınıp yazılır (tembel chunk, font)", async () => {
    client_urls.set("sahne", PRESENT);
    const FONT = `${ORIGIN}/_next/static/media/font-1a2b.woff2`;
    expect(await text(await dispatch(FONT, { client: "sahne" }))).toBe("ağ");
    expect(urls_in(STATIC)).toEqual([FONT]);
    offline();
    expect(await text(await dispatch(FONT, { client: "sahne" }))).toBe("ağ");
  });

  it("önbelleğe yazılamasa da (kota) ağdan gelen dosya döner", async () => {
    client_urls.set("sahne", PRESENT);
    const open = caches.api.open;
    caches.api.open = async (name: string) => ({
      ...(await open(name)),
      put: async () => {
        throw new DOMException("dolu", "QuotaExceededError");
      },
    });
    expect(await text(await dispatch(CHUNK, { client: "sahne" }))).toBe("ağ");
  });

  it("başka sayfa istiyorsa önbelleğe bakılmaz ve yazılmaz", async () => {
    client_urls.set("detay", `${ORIGIN}/review/selections/${ID}`);
    await dispatch(CHUNK, { client: "detay" });
    await dispatch(CHUNK);
    expect(names()).toEqual([]);
    expect(network).toHaveBeenCalledTimes(2);
  });
});
