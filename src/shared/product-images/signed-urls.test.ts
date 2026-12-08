import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { IMAGE_BUCKET } from "./bucket";
import { SIGNED_URL_TTL_SECONDS, signStorageKeys } from "./signed-urls";

type SignedItem = { path: string | null; signedUrl: string; error: string | null };

function client(response: { data: SignedItem[] | null; error: { message: string } | null }) {
  const createSignedUrls = vi.fn(async () => response);
  const from = vi.fn(() => ({ createSignedUrls }));
  // Yalnızca yardımcının kullandığı parça taklit edilir.
  const supabase = { storage: { from } } as unknown as Parameters<typeof signStorageKeys>[0];
  return { supabase, from, createSignedUrls };
}

describe("signStorageKeys", () => {
  it("anahtarları özel bucket'ta imza süresiyle imzalar", async () => {
    const { supabase, from, createSignedUrls } = client({
      data: [
        { path: "p/a.jpg", signedUrl: "https://imza.test/a", error: null },
        { path: "p/b.png", signedUrl: "https://imza.test/b", error: null },
      ],
      error: null,
    });

    const urls = await signStorageKeys(supabase, ["p/a.jpg", "p/b.png"]);

    expect(from).toHaveBeenCalledWith(IMAGE_BUCKET);
    expect(createSignedUrls).toHaveBeenCalledWith(["p/a.jpg", "p/b.png"], SIGNED_URL_TTL_SECONDS);
    expect(urls.get("p/a.jpg")).toBe("https://imza.test/a");
    expect(urls.get("p/b.png")).toBe("https://imza.test/b");
  });

  it("imzalanamayan anahtar null döner, diğerleri etkilenmez", async () => {
    const { supabase } = client({
      data: [
        { path: "p/a.jpg", signedUrl: "https://imza.test/a", error: null },
        {
          path: "p/b.png",
          signedUrl: "",
          error: "Either the object does not exist or you do not have access to it",
        },
      ],
      error: null,
    });

    const urls = await signStorageKeys(supabase, ["p/a.jpg", "p/b.png", "p/c.webp"]);

    expect(urls.get("p/a.jpg")).toBe("https://imza.test/a");
    expect(urls.get("p/b.png")).toBeNull();
    // Yanıtta hiç dönmeyen anahtar da null.
    expect(urls.get("p/c.webp")).toBeNull();
  });

  it("toplu hatada hata fırlatmaz, bütün anahtarlar null döner", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { supabase } = client({ data: null, error: { message: "boom" } });

    const urls = await signStorageKeys(supabase, ["p/a.jpg"]);

    expect(urls.get("p/a.jpg")).toBeNull();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("boş listede Storage'a istek atmaz", async () => {
    const { supabase, createSignedUrls } = client({ data: [], error: null });

    const urls = await signStorageKeys(supabase, []);

    expect(urls.size).toBe(0);
    expect(createSignedUrls).not.toHaveBeenCalled();
  });

  it("tekrarlanan anahtarı bir kez imzalar", async () => {
    const { supabase, createSignedUrls } = client({
      data: [{ path: "p/a.jpg", signedUrl: "https://imza.test/a", error: null }],
      error: null,
    });

    await signStorageKeys(supabase, ["p/a.jpg", "p/a.jpg"]);

    expect(createSignedUrls).toHaveBeenCalledWith(["p/a.jpg"], SIGNED_URL_TTL_SECONDS);
  });

  it("imza süresi 5 dakika", () => {
    expect(SIGNED_URL_TTL_SECONDS).toBe(300);
  });
});
