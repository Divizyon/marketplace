import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OFFLINE_MAX_AGE_MS, save_local, type LocalPresentation } from "../stage-cache";
import { PresentationOfflineCache } from "./PresentationOfflineCache";

const ID = "0b9f3c2e-6a4d-4e1f-9a7b-2c3d4e5f6a7b";
const A = "a0000000-0000-4000-8000-000000000001";
const B = "b0000000-0000-4000-8000-000000000002";
const LOCAL: LocalPresentation = {
  state: {
    selection_id: ID,
    phase: "live",
    current_product_id: null,
    presented_product_ids: [],
    is_rehearsal: false,
    updated_at: "2026-12-16T09:00:00.000Z",
  },
  version: "v1",
  pending: null,
};

let names: Set<string>;
let pages: Map<string, Set<string>>;
let sw: {
  register: ReturnType<typeof vi.fn>;
  getRegistrations: ReturnType<typeof vi.fn>;
  ready: Promise<{ active: { postMessage: ReturnType<typeof vi.fn> } }>;
};
let post: ReturnType<typeof vi.fn>;

function registration(script: string) {
  return {
    active: { scriptURL: `${location.origin}${script}` },
    unregister: vi.fn(async () => true),
  };
}

const SESSION = "sb-proje-auth-token";
const set_cookie = (name: string, value = "base64-eyJ4IjoxfQ") =>
  (document.cookie = `${name}=${value}; path=/`);
const drop_cookie = (name: string) =>
  (document.cookie = `${name}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  set_cookie(SESSION);
  window.history.replaceState(null, "", `/review/selections/${ID}/present`);
  names = new Set();
  pages = new Map();
  vi.stubGlobal("caches", {
    keys: async () => [...names],
    delete: async (name: string) => names.delete(name),
    open: async (name: string) => ({
      delete: async (url: string) => pages.get(name)?.delete(url) ?? false,
    }),
  });
  post = vi.fn();
  sw = {
    register: vi.fn(async () => ({})),
    getRegistrations: vi.fn(async () => []),
    ready: Promise.resolve({ active: { postMessage: post } }),
  };
  Object.defineProperty(navigator, "serviceWorker", { value: sw, configurable: true });
  vi.spyOn(performance, "getEntriesByType").mockReturnValue([
    { name: `${location.origin}/_next/static/chunks/app-1.js` },
    { name: `${location.origin}/_next/static/media/font-1.woff2` },
    { name: `${location.origin}/api/x` },
    { name: "https://proje.supabase.co/storage/v1/object/sign/k.webp" },
  ] as PerformanceEntry[]);
});

afterEach(() => {
  for (const name of [SESSION, `${SESSION}.0`, `${SESSION}.1`]) drop_cookie(name);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "serviceWorker");
});

async function mount(published = true, viewer_id = A) {
  render(
    <PresentationOfflineCache selection_id={ID} viewer_id={viewer_id} published={published} />,
  );
  await act(async () => {});
}

describe("yayındaki seçki", () => {
  it("SW sürümlü adresle, ömürle ve updateViaCache none ile kaydedilir; sayfa ve static warm edilir", async () => {
    vi.stubEnv("SW_VERSION", "abc123");
    await mount();
    expect(sw.register).toHaveBeenCalledWith(`/sw.js?v=abc123&ttl=${OFFLINE_MAX_AGE_MS}`, {
      scope: "/",
      updateViaCache: "none",
    });
    expect(post).toHaveBeenCalledWith({
      type: "warm",
      viewer: A,
      urls: [
        `/review/selections/${ID}/present`,
        `${location.origin}/_next/static/chunks/app-1.js`,
        `${location.origin}/_next/static/media/font-1.woff2`,
      ],
    });
  });

  it("başka kullanıcının yerel kayıtları, kapakları ve sayfa kopyaları silinir", async () => {
    save_local(A, ID, LOCAL);
    save_local(B, ID, LOCAL);
    names.add(`presentation:${A}:${ID}`);
    names.add(`presentation:${B}:${ID}`);
    names.add(`presentation-sw:v1:user:${B}`);
    await mount();
    expect(localStorage.getItem(`presentation:${A}:${ID}`)).not.toBeNull();
    expect(localStorage.getItem(`presentation:${B}:${ID}`)).toBeNull();
    expect([...names]).toEqual([`presentation:${A}:${ID}`]);
  });

  it("Service Worker desteklenmiyorsa sessizce yalnızca temizlik yapılır", async () => {
    Reflect.deleteProperty(navigator, "serviceWorker");
    save_local(B, ID, LOCAL);
    await expect(mount()).resolves.toBeUndefined();
    expect(localStorage.getItem(`presentation:${B}:${ID}`)).toBeNull();
  });
});

describe("yayında olmayan seçki (taslak, kapalı, arşiv)", () => {
  it("SW kaydedilmez, warm gitmez, iki sayfanın kopyası silinir", async () => {
    const cache = `presentation-sw:v1:user:${A}`;
    const other = `${location.origin}/review/selections/${B}/present`;
    names.add(cache);
    pages.set(
      cache,
      new Set([
        `${location.origin}/review/selections/${ID}/present`,
        `${location.origin}/review/selections/${ID}/presenter`,
        other,
      ]),
    );
    await mount(false);
    expect(sw.register).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
    expect([...pages.get(cache)!]).toEqual([other]);
  });
});

describe("kapatma anahtarı (NEXT_PUBLIC_PRESENTATION_OFFLINE)", () => {
  it('"off" iken SW kaydedilmez, kurulu SW ve sayfa kopyaları kaldırılır; açık kaydın T-075 verisi kalır', async () => {
    vi.stubEnv("NEXT_PUBLIC_PRESENTATION_OFFLINE", "off");
    const ours = registration("/sw.js");
    const foreign = registration("/baska-sw.js");
    sw.getRegistrations.mockResolvedValue([ours, foreign]);
    save_local(A, ID, LOCAL);
    save_local(B, ID, LOCAL);
    for (const name of [
      `presentation:${A}:${ID}`,
      `presentation:${B}:${ID}`,
      `presentation-sw:v1:user:${A}`,
      "presentation-sw:v1:static",
      "baska-onbellek",
    ]) {
      names.add(name);
    }
    await mount();
    expect(sw.register).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
    expect(ours.unregister).toHaveBeenCalled();
    expect(foreign.unregister).not.toHaveBeenCalled();
    expect(localStorage.getItem(`presentation:${A}:${ID}`)).not.toBeNull();
    expect(localStorage.getItem(`presentation:${B}:${ID}`)).toBeNull();
    expect([...names].sort()).toEqual([`presentation:${A}:${ID}`, "baska-onbellek"].sort());
  });

  it.each([undefined, "on"])("değer %s iken açık: SW kaydedilir", async (value) => {
    if (value) vi.stubEnv("NEXT_PUBLIC_PRESENTATION_OFFLINE", value);
    await mount();
    expect(sw.register).toHaveBeenCalled();
  });
});

describe("oturum çerezi yoksa (çıkış yapılmış cihaz)", () => {
  function seed() {
    save_local(A, ID, LOCAL);
    save_local(B, ID, LOCAL);
    localStorage.setItem("baska-ozellik", "kalir");
    for (const name of [
      `presentation:${A}:${ID}`,
      `presentation-sw:v1:user:${A}`,
      "presentation-sw:v1:static",
      "baska-onbellek",
    ]) {
      names.add(name);
    }
  }

  it("tüm sunum kayıtları, kapaklar ve sayfa kopyaları silinir; SW kaydedilmez; sekme bir kez yenilenir", async () => {
    drop_cookie(SESSION);
    seed();
    await mount();
    expect(sw.register).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
    expect(localStorage.getItem(`presentation:${A}:${ID}`)).toBeNull();
    expect(localStorage.getItem(`presentation:${B}:${ID}`)).toBeNull();
    expect(localStorage.getItem("baska-ozellik")).toBe("kalir");
    expect([...names]).toEqual(["baska-onbellek"]);
    expect(sessionStorage.getItem("presentation-signed-out-reload")).toBe("1");
  });

  it.each([".0", ".1"])(
    "parçalı çerez (%s) oturum sayılır; oturum varken yenileme koruması sıfırlanır",
    async (part) => {
      drop_cookie(SESSION);
      set_cookie(`${SESSION}${part}`);
      sessionStorage.setItem("presentation-signed-out-reload", "1");
      await mount();
      expect(sw.register).toHaveBeenCalled();
      expect(sessionStorage.getItem("presentation-signed-out-reload")).toBeNull();
    },
  );

  it("yalnız -auth-token-code-verifier ya da değerinde oturum adı geçen çerez oturum sayılmaz", async () => {
    drop_cookie(SESSION);
    set_cookie("sb-proje-auth-token-code-verifier", "1");
    set_cookie("baska", "sb-proje-auth-token=1");
    await mount();
    expect(sw.register).not.toHaveBeenCalled();
    drop_cookie("sb-proje-auth-token-code-verifier");
    drop_cookie("baska");
  });
});
