// @vitest-environment node
import { readFile } from "node:fs/promises";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SIGNED_CACHE_LIFE } from "@/shared/cache/tags";

vi.mock("server-only", () => ({}));

const createSignedUrl = vi.fn();
const from = vi.fn((bucket: string) => ({
  createSignedUrl: (key: string, ttl: number) => createSignedUrl(bucket, key, ttl),
}));
const createClient = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient,
  createPublicClient: () => ({ storage: { from } }),
}));

const {
  LOCAL_URL_CACHE_LIFE,
  PUBLIC_SIGNED_URL_TTL_SECONDS,
  SHARED_URL_CACHE_LIFE,
  signPublicStorageKeys,
} = await import("./public-signed-urls");

beforeEach(() => {
  createSignedUrl.mockReset().mockImplementation(async (_bucket: string, key: string) => ({
    data: { signedUrl: `https://imza.test/${key}` },
    error: null,
  }));
  from.mockClear();
  createClient.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("signPublicStorageKeys", () => {
  it("her anahtarı bir kez, uzun ömürle imzalar", async () => {
    const urls = await signPublicStorageKeys(["p/a.jpg", "p/b.jpg", "p/a.jpg"]);

    expect([...urls]).toEqual([
      ["p/a.jpg", "https://imza.test/p/a.jpg"],
      ["p/b.jpg", "https://imza.test/p/b.jpg"],
    ]);
    expect(createSignedUrl.mock.calls).toEqual([
      ["marketplace-product-images", "p/a.jpg", PUBLIC_SIGNED_URL_TTL_SECONDS],
      ["marketplace-product-images", "p/b.jpg", PUBLIC_SIGNED_URL_TTL_SECONDS],
    ]);
  });

  it("verilen bucket'ı kullanır; boş listede Storage'a gitmez", async () => {
    await signPublicStorageKeys([]);
    expect(from).not.toHaveBeenCalled();

    await signPublicStorageKeys(["t/logo.png"], "marketplace-team-images");
    expect(from).toHaveBeenCalledExactlyOnceWith("marketplace-team-images");
  });

  it("kullanıcının oturumunu kullanmaz; Storage'ın ziyaretçiye açmadığı taslak görsel null döner", async () => {
    createSignedUrl.mockImplementation(async (_bucket: string, key: string) =>
      key === "taslak/a.jpg"
        ? { data: null, error: { message: "Object not found" } }
        : { data: { signedUrl: "https://imza.test/yayinda" }, error: null },
    );

    const urls = await signPublicStorageKeys(["taslak/a.jpg", "yayinda/a.jpg"]);

    expect(createClient).not.toHaveBeenCalled();
    expect(urls.get("taslak/a.jpg")).toBeNull();
    expect(urls.get("yayinda/a.jpg")).toBe("https://imza.test/yayinda");
  });
});

describe("önbellek", () => {
  it("üst üste binen önbellek süreleri adres ömründen kısadır: süresi dolmuş adres dönmez", () => {
    // Adres önce paylaşılan katmanda, sonra örneğin belleğinde, sonra sorgu önbelleğinde yaşlanır.
    const oldest =
      SHARED_URL_CACHE_LIFE.expire + LOCAL_URL_CACHE_LIFE.expire + SIGNED_CACHE_LIFE.expire;
    expect(oldest).toBeLessThan(PUBLIC_SIGNED_URL_TTL_SECONDS - 60 * 60);
  });

  it("imzalama paylaşılan önbellektedir", async () => {
    // Vitest "use cache" yönergesini çalıştırmaz; silinirse adres her okumada değişir ve hiçbir
    // test düşmezdi.
    const source = await readFile(path.join(import.meta.dirname, "public-signed-urls.ts"), "utf8");
    expect(source).toMatch(/function sign_shared\([^)]*\)[^{]*\{\s*"use cache: remote";/);
    expect(source).toMatch(/function sign_local\([^)]*\)[^{]*\{\s*"use cache";/);
  });
});
