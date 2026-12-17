import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  forget_offline_pages,
  load_local,
  OFFLINE_MAX_AGE_MS,
  preload_covers,
  prune_offline,
  resume_from,
  save_local,
  type LocalPresentation,
} from "./stage-cache";
import type { PresentationState } from "./types";

const STATE: PresentationState = {
  selection_id: "s1",
  phase: "live",
  current_product_id: "p2",
  presented_product_ids: ["p1", "p2"],
  is_rehearsal: false,
  updated_at: "2026-12-14T10:05:00.000Z",
};
const LOCAL: LocalPresentation = {
  state: STATE,
  version: "v3",
  pending: { phase: "live", product_id: "p2" },
};

const A = "a0000000-0000-4000-8000-000000000001";
const B = "b0000000-0000-4000-8000-000000000002";

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("yerel sunum kaydı (AC-4.2.5-02)", () => {
  it("yalnızca durum, sürüm, bekleyen yazım ve yazılma zamanı saklanır; kullanıcıya bağlıdır", () => {
    save_local(A, "s1", LOCAL);
    const stored = JSON.parse(localStorage.getItem(`presentation:${A}:s1`)!);
    expect(Object.keys(stored)).toEqual(["state", "version", "pending", "saved_at"]);
    expect(load_local(A, "s1")).toEqual(LOCAL);
    expect(load_local(A, "s2")).toBeNull();
    expect(load_local(B, "s1")).toBeNull();
  });

  it("8 saati geçen ya da eski biçimdeki (zamansız) kayıt okunmaz", () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-16T09:00:00Z") });
    save_local(A, "s1", LOCAL);
    vi.advanceTimersByTime(OFFLINE_MAX_AGE_MS);
    expect(load_local(A, "s1")).toEqual(LOCAL);
    vi.advanceTimersByTime(1);
    expect(load_local(A, "s1")).toBeNull();
    localStorage.setItem(`presentation:${A}:s2`, JSON.stringify(LOCAL));
    expect(load_local(A, "s2")).toBeNull();
  });

  it("depolama kapalı ya da bozuksa sessizce atlanır", () => {
    localStorage.setItem(`presentation:${A}:s1`, "{bozuk");
    expect(load_local(A, "s1")).toBeNull();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("dolu", "QuotaExceededError");
    });
    expect(() => save_local(A, "s1", LOCAL)).not.toThrow();
    vi.restoreAllMocks();
  });

  describe("yenilemede yerel kayıt mı DB mi (sürüm = kaydın updated_at'i)", () => {
    const at = (version: string | null): LocalPresentation => ({ ...LOCAL, version });
    const DB = "2026-12-14T10:05:00.123456+00:00";

    it("eşit sürüm: yerel kazanır", () => {
      expect(resume_from(at(DB), DB)).toEqual(at(DB));
      // Ayrıştırılamasa da birebir aynı sürüm aynı kayda dayanır.
      expect(resume_from(LOCAL, "v3")).toBe(LOCAL);
    });

    it("yerel daha yeni (önbellekteki sayfa eski sürümü taşıyor): yerel kazanır", () => {
      expect(resume_from(at("2026-12-14T10:07:00.5+00:00"), DB)).toEqual(
        at("2026-12-14T10:07:00.5+00:00"),
      );
    });

    it("yerel daha eski (başka pencere ya da cihaz yazdı, sayfa güncel): DB kazanır", () => {
      expect(resume_from(at("2026-12-14T10:04:59.999+00:00"), DB)).toBeNull();
    });

    it("aynı milisaniyede mikrosaniye farkı da sayılır (Postgres updated_at)", () => {
      expect(resume_from(at("2026-12-14T10:05:00.123100+00:00"), DB)).toBeNull();
      expect(resume_from(at("2026-12-14T10:05:00.123900+00:00"), DB)).toEqual(
        at("2026-12-14T10:05:00.123900+00:00"),
      );
      expect(resume_from(at("2026-12-14T10:05:00.1234+00:00"), DB)).toBeNull();
    });

    it("yalnız biri null: DB kazanır", () => {
      expect(resume_from(at(null), DB)).toBeNull();
      expect(resume_from(at(DB), null)).toBeNull();
      expect(resume_from(null, DB)).toBeNull();
    });

    it("ikisi de null (ilk koşu, sunum kaydı hiç yazılmadı): yerel kazanır", () => {
      expect(resume_from(at(null), null)).toEqual(at(null));
    });

    it("ayrıştırılamayan sürüm: DB kazanır", () => {
      expect(resume_from(at("bozuk"), DB)).toBeNull();
      expect(resume_from(at("2026-12-14T10:07:00+00:00"), "bozuk")).toBeNull();
      expect(resume_from(LOCAL, "v4")).toBeNull();
    });
  });
});

describe("kapak önbelleği (AC-4.2.5-01)", () => {
  function fake_cache() {
    const store = new Map<string, Response>();
    const cache = {
      put: vi.fn(async (key: string, response: Response) => void store.set(key, response)),
      match: vi.fn(async (key: string) => store.get(key)?.clone()),
    };
    const open = vi.fn(async () => cache);
    vi.stubGlobal("caches", { open });
    return { cache, store, open };
  }

  beforeEach(() => {
    let n = 0;
    URL.createObjectURL = () => `blob:kapak-${++n}`; // jsdom'da yok
  });

  it("kapak indirilir, ürün kimliğiyle önbelleğe yazılır, blob adresi döner", async () => {
    const { cache, store, open } = fake_cache();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Blob(["x"], { type: "image/webp" }))),
    );
    const map = await preload_covers(A, "s1", [
      { product_id: "p1", url: "https://storage.test/imzali?token=1" },
      { product_id: "p2", url: null },
    ]);
    expect(map.get("p1")).toMatch(/^blob:/);
    expect(map.get("p2")).toBeNull();
    expect([...store.keys()]).toEqual(["/__presentation/s1/cover/p1"]);
    expect(cache.put).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith(`presentation:${A}:s1`);
  });

  it("indirilemezse önbellekteki kopya, o da yoksa imzalı adres", async () => {
    const { store } = fake_cache();
    store.set("/__presentation/s1/cover/p1", new Response(new Blob(["eski"])));
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const map = await preload_covers(A, "s1", [
      { product_id: "p1", url: "https://storage.test/1" },
      { product_id: "p2", url: "https://storage.test/2" },
    ]);
    expect(map.get("p1")).toMatch(/^blob:/);
    expect(map.get("p2")).toBe("https://storage.test/2");
  });

  it("cache_only: adres yok, ağa gidilmez; önbellekteki kapak gelir, yoksa null (SW kopyası)", async () => {
    const { store } = fake_cache();
    store.set("/__presentation/s1/cover/p1", new Response(new Blob(["eski"])));
    const network = vi.fn();
    vi.stubGlobal("fetch", network);
    const map = await preload_covers(
      A,
      "s1",
      [
        { product_id: "p1", url: null },
        { product_id: "p2", url: null },
      ],
      true,
    );
    expect(map.get("p1")).toMatch(/^blob:/);
    expect(map.get("p2")).toBeNull();
    expect(network).not.toHaveBeenCalled();
  });

  it("Cache API yoksa da çalışır", async () => {
    vi.stubGlobal("caches", undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 403 })),
    );
    const map = await preload_covers(A, "s1", [
      { product_id: "p1", url: "https://storage.test/1" },
    ]);
    expect(map.get("p1")).toBe("https://storage.test/1");
  });
});

describe("cihazdaki kayıtların temizliği (T-107)", () => {
  const ID = "0b9f3c2e-6a4d-4e1f-9a7b-2c3d4e5f6a7b";
  let names: Set<string>;
  let pages: Map<string, Set<string>>;

  beforeEach(() => {
    names = new Set();
    pages = new Map();
    vi.stubGlobal("caches", {
      keys: async () => [...names],
      delete: async (name: string) => names.delete(name),
      open: async (name: string) => ({
        delete: async (url: string) => pages.get(name)?.delete(url) ?? false,
      }),
    });
  });

  const seed = (...list: string[]) => list.forEach((n) => names.add(n));

  it("başka kullanıcının ve eski biçimin yerel kayıtları, kapakları ve sayfa kopyaları silinir", async () => {
    save_local(A, "s1", LOCAL);
    save_local(B, "s1", LOCAL);
    localStorage.setItem("presentation:s1", JSON.stringify(LOCAL));
    localStorage.setItem("baska-ozellik", "kalir");
    seed(
      `presentation:${A}:s1`,
      `presentation:${B}:s1`,
      "presentation:s1",
      `presentation-sw:v1:user:${A}`,
      `presentation-sw:v1:user:${B}`,
      "presentation-sw:v1:static",
      "baska-onbellek",
    );
    await prune_offline(A, "s1");
    expect(load_local(A, "s1")).toEqual(LOCAL);
    expect(localStorage.getItem(`presentation:${B}:s1`)).toBeNull();
    expect(localStorage.getItem("presentation:s1")).toBeNull();
    expect(localStorage.getItem("baska-ozellik")).toBe("kalir");
    expect([...names].sort()).toEqual(
      [
        `presentation:${A}:s1`,
        `presentation-sw:v1:user:${A}`,
        "presentation-sw:v1:static",
        "baska-onbellek",
      ].sort(),
    );
  });

  it("süresi geçmiş kendi kaydı ve o seçkinin kapakları silinir; açık seçkinin kapakları kalır", async () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-16T09:00:00Z") });
    save_local(A, "s1", LOCAL);
    save_local(A, "s2", LOCAL);
    vi.advanceTimersByTime(OFFLINE_MAX_AGE_MS + 1);
    save_local(A, "s3", LOCAL);
    seed(`presentation:${A}:s1`, `presentation:${A}:s2`, `presentation:${A}:s3`);
    await prune_offline(A, "s1");
    expect(localStorage.getItem(`presentation:${A}:s1`)).toBeNull();
    expect(localStorage.getItem(`presentation:${A}:s2`)).toBeNull();
    expect(localStorage.getItem(`presentation:${A}:s3`)).not.toBeNull();
    expect([...names].sort()).toEqual([`presentation:${A}:s1`, `presentation:${A}:s3`].sort());
  });

  it("kullanıcı verilmezse (kapatma anahtarı) tüm sunum kayıtları ve önbellekleri silinir", async () => {
    save_local(A, "s1", LOCAL);
    save_local(B, "s2", LOCAL);
    seed(
      `presentation:${A}:s1`,
      `presentation-sw:v1:user:${A}`,
      "presentation-sw:v1:static",
      "baska-onbellek",
    );
    await prune_offline(null);
    expect(localStorage.length).toBe(0);
    expect([...names]).toEqual(["baska-onbellek"]);
  });

  it("yayında olmayan seçkinin iki sayfa kopyası her kullanıcı önbelleğinden silinir", async () => {
    const present = `${location.origin}/review/selections/${ID}/present`;
    const presenter = `${location.origin}/review/selections/${ID}/presenter`;
    const other = `${location.origin}/review/selections/${B}/present`;
    seed(`presentation-sw:v1:user:${A}`, "presentation-sw:v1:static");
    pages.set(`presentation-sw:v1:user:${A}`, new Set([present, presenter, other]));
    await forget_offline_pages(ID);
    expect([...pages.get(`presentation-sw:v1:user:${A}`)!]).toEqual([other]);
  });

  it("Cache API yoksa da çalışır", async () => {
    vi.stubGlobal("caches", undefined);
    await expect(prune_offline(A)).resolves.toBeUndefined();
    await expect(forget_offline_pages(ID)).resolves.toBeUndefined();
  });
});
