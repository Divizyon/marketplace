import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSessionUser, insert, rpc, from } = vi.hoisted(() => {
  const insert = vi.fn();
  const rpc = vi.fn();
  const from = vi.fn(() => ({ insert }));
  return { getSessionUser: vi.fn(), insert, rpc, from };
});

vi.mock("@/lib/auth/session", () => ({ getSessionUser }));
vi.mock("./engagement-db", () => ({ engagementDb: async () => ({ from, rpc }) }));

const { deleteOwnProductComment, submitProductComment } = await import("./comment-actions");

// Sentetik kimlikler (repo public).
const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const COMMENT_ID = "00000000-0000-4000-8000-0000000000c1";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  getSessionUser.mockResolvedValue({ id: "00000000-0000-4000-8000-0000000000aa" });
  insert.mockResolvedValue({ error: null });
  rpc.mockResolvedValue({ data: true, error: null });
});

describe("submitProductComment (T-154)", () => {
  it("kırpılmış metni product_id ile ekler; yazar kimliği ve durum göndermez", async () => {
    await expect(submitProductComment(PRODUCT_ID, "  Güzel ürün  ")).resolves.toEqual({ ok: true });
    expect(from).toHaveBeenCalledWith("product_comments");
    expect(insert).toHaveBeenCalledWith({ product_id: PRODUCT_ID, body: "Güzel ürün" });
  });

  it.each([
    ["kısa", "a", "Yorum en az 2 karakter olmalı."],
    ["uzun", "a".repeat(1001), "Yorum en fazla 1000 karakter olabilir."],
  ])("%s yorum sunucuda da reddedilir, veritabanına gitmez", async (_, body, error) => {
    await expect(submitProductComment(PRODUCT_ID, body)).resolves.toEqual({ ok: false, error });
    expect(insert).not.toHaveBeenCalled();
  });

  it("geçersiz ürün kimliği reddedilir", async () => {
    await expect(submitProductComment("x", "Güzel ürün")).resolves.toMatchObject({ ok: false });
    expect(insert).not.toHaveBeenCalled();
  });

  it("girişsiz: yazmaz", async () => {
    getSessionUser.mockResolvedValue(null);
    await expect(submitProductComment(PRODUCT_ID, "Güzel ürün")).resolves.toEqual({
      ok: false,
      error: "Yorum için giriş yap.",
    });
    expect(insert).not.toHaveBeenCalled();
  });

  it("Yayında olmayan ürün (RLS, 42501) anlaşılır hata döner", async () => {
    insert.mockResolvedValue({ error: { code: "42501", message: "rls" } });
    await expect(submitProductComment(PRODUCT_ID, "Güzel ürün")).resolves.toEqual({
      ok: false,
      error: "Bu ürüne şu an yorum yazılamıyor.",
    });
  });
});

describe("deleteOwnProductComment (T-154)", () => {
  it("kendi yorumunu RPC ile siler", async () => {
    await expect(deleteOwnProductComment(COMMENT_ID)).resolves.toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("delete_own_product_comment", { p_comment_id: COMMENT_ID });
  });

  it("başkasının ya da zaten silinmiş yorumda (false) hata döner", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    await expect(deleteOwnProductComment(COMMENT_ID)).resolves.toEqual({
      ok: false,
      error: "Yorum bulunamadı ya da zaten silinmiş.",
    });
  });

  it("girişsiz ya da geçersiz kimlikte RPC çağrılmaz", async () => {
    await expect(deleteOwnProductComment("1; drop")).resolves.toMatchObject({ ok: false });
    getSessionUser.mockResolvedValue(null);
    await expect(deleteOwnProductComment(COMMENT_ID)).resolves.toMatchObject({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("RPC hatasında genel hata döner", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "boom" } });
    await expect(deleteOwnProductComment(COMMENT_ID)).resolves.toEqual({
      ok: false,
      error: "Yorum silinemedi. Tekrar dene.",
    });
  });
});
