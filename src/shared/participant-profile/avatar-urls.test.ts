import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { AVATAR_BUCKET, signAvatarKeys } = await import("./avatar-urls");

type Signed = { path: string | null; signedUrl: string; error: string | null };

function client(data: Signed[] | null, error: { message: string } | null = null) {
  const createSignedUrls = vi.fn(async () => ({ data, error }));
  const from = vi.fn(() => ({ createSignedUrls }));
  return {
    supabase: { storage: { from } } as unknown as Parameters<typeof signAvatarKeys>[0],
    from,
    createSignedUrls,
  };
}

describe("signAvatarKeys (T-113 · AC-7.1.3-03, divizyon-veri #283)", () => {
  it("avatars bucket'ında, tekrarsız anahtarlarla imzalar; imzalanamayan null", async () => {
    const { supabase, from, createSignedUrls } = client([
      { path: "u1/a.jpg", signedUrl: "https://example.invalid/a", error: null },
      { path: "u2/b.jpg", signedUrl: "", error: "Object not found" },
    ]);
    const urls = await signAvatarKeys(supabase, ["u1/a.jpg", "u2/b.jpg", "u1/a.jpg"]);
    expect(from).toHaveBeenCalledWith(AVATAR_BUCKET);
    expect(createSignedUrls).toHaveBeenCalledWith(["u1/a.jpg", "u2/b.jpg"], expect.any(Number));
    expect([...urls]).toEqual([
      ["u1/a.jpg", "https://example.invalid/a"],
      ["u2/b.jpg", null],
    ]);
  });

  it("anahtar yoksa istek atmaz", async () => {
    const { supabase, from } = client([]);
    expect((await signAvatarKeys(supabase, [])).size).toBe(0);
    expect(from).not.toHaveBeenCalled();
  });

  it("toplu hatada bütün anahtarlar null döner, hata fırlatmaz", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { supabase } = client(null, { message: "denied" });
    const urls = await signAvatarKeys(supabase, ["u1/a.jpg"]);
    expect(urls.get("u1/a.jpg")).toBeNull();
    spy.mockRestore();
  });
});
