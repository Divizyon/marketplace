import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  load_local,
  preload_covers,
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

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("yerel sunum kaydı (AC-4.2.5-02)", () => {
  it("yalnızca durum, sürüm ve bekleyen yazım saklanır; geri okunur", () => {
    save_local("s1", LOCAL);
    expect(JSON.parse(localStorage.getItem("presentation:s1")!)).toEqual(LOCAL);
    expect(Object.keys(JSON.parse(localStorage.getItem("presentation:s1")!))).toEqual([
      "state",
      "version",
      "pending",
    ]);
    expect(load_local("s1")).toEqual(LOCAL);
    expect(load_local("s2")).toBeNull();
  });

  it("depolama kapalı ya da bozuksa sessizce atlanır", () => {
    localStorage.setItem("presentation:s1", "{bozuk");
    expect(load_local("s1")).toBeNull();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("dolu", "QuotaExceededError");
    });
    expect(() => save_local("s1", LOCAL)).not.toThrow();
    vi.restoreAllMocks();
  });

  it("yerel kayıt DB sürümüne dayanıyorsa kazanır, yoksa DB", () => {
    expect(resume_from(LOCAL, "v3")).toBe(LOCAL);
    expect(resume_from(LOCAL, "v4")).toBeNull();
    expect(resume_from(null, "v3")).toBeNull();
  });
});

describe("kapak önbelleği (AC-4.2.5-01)", () => {
  function fake_cache() {
    const store = new Map<string, Response>();
    const cache = {
      put: vi.fn(async (key: string, response: Response) => void store.set(key, response)),
      match: vi.fn(async (key: string) => store.get(key)?.clone()),
    };
    vi.stubGlobal("caches", { open: vi.fn(async () => cache) });
    return { cache, store };
  }

  beforeEach(() => {
    let n = 0;
    URL.createObjectURL = () => `blob:kapak-${++n}`; // jsdom'da yok
  });

  it("kapak indirilir, ürün kimliğiyle önbelleğe yazılır, blob adresi döner", async () => {
    const { cache, store } = fake_cache();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Blob(["x"], { type: "image/webp" }))),
    );
    const map = await preload_covers("s1", [
      { product_id: "p1", url: "https://storage.test/imzali?token=1" },
      { product_id: "p2", url: null },
    ]);
    expect(map.get("p1")).toMatch(/^blob:/);
    expect(map.get("p2")).toBeNull();
    expect([...store.keys()]).toEqual(["/__presentation/s1/cover/p1"]);
    expect(cache.put).toHaveBeenCalledTimes(1);
  });

  it("indirilemezse önbellekteki kopya, o da yoksa imzalı adres", async () => {
    const { store } = fake_cache();
    store.set("/__presentation/s1/cover/p1", new Response(new Blob(["eski"])));
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const map = await preload_covers("s1", [
      { product_id: "p1", url: "https://storage.test/1" },
      { product_id: "p2", url: "https://storage.test/2" },
    ]);
    expect(map.get("p1")).toMatch(/^blob:/);
    expect(map.get("p2")).toBe("https://storage.test/2");
  });

  it("Cache API yoksa da çalışır", async () => {
    vi.stubGlobal("caches", undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 403 })),
    );
    const map = await preload_covers("s1", [{ product_id: "p1", url: "https://storage.test/1" }]);
    expect(map.get("p1")).toBe("https://storage.test/1");
  });
});
