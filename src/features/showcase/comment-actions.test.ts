import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSessionUser, isProgramTeam, insert, rpc, from } = vi.hoisted(() => {
  const insert = vi.fn();
  const rpc = vi.fn();
  const from = vi.fn(() => ({ insert }));
  return { getSessionUser: vi.fn(), isProgramTeam: vi.fn(), insert, rpc, from };
});

vi.mock("@/lib/auth/session", () => ({ getSessionUser }));
vi.mock("@/lib/auth/permissions", () => ({ isProgramTeam }));
vi.mock("./engagement-db", () => ({ engagementDb: async () => ({ from, rpc }) }));

const { deleteOwnProductComment, removeApprovedComment, submitProductComment } =
  await import("./comment-actions");

// Sentetik kimlikler (repo public).
const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const COMMENT_ID = "00000000-0000-4000-8000-0000000000c1";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  getSessionUser.mockResolvedValue({ id: "00000000-0000-4000-8000-0000000000aa" });
  insert.mockResolvedValue({ error: null });
  rpc.mockResolvedValue({ data: true, error: null });
  isProgramTeam.mockResolvedValue(true);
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

  it("günlük sınır (#305: 54000, comment_daily_limit) formda gösterilecek mesajı döner", async () => {
    insert.mockResolvedValue({
      error: { code: "54000", hint: "comment_daily_limit", message: "limit" },
    });
    await expect(submitProductComment(PRODUCT_ID, "Güzel ürün")).resolves.toEqual({
      ok: false,
      error: "Bugün en fazla 10 yorum yazabilirsin.",
    });
  });

  it("başka hint'li 54000 genel hata kalır", async () => {
    insert.mockResolvedValue({ error: { code: "54000", hint: "other", message: "limit" } });
    await expect(submitProductComment(PRODUCT_ID, "Güzel ürün")).resolves.toEqual({
      ok: false,
      error: "Yorum gönderilemedi. Tekrar dene.",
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

describe("removeApprovedComment (T-154, PO geri bildirimi)", () => {
  it("Program Ekibi onaylı yorumu rejected yapar; gerekçe kırpılır", async () => {
    rpc.mockResolvedValue({ data: "2026-12-19T10:00:00Z", error: null });
    await expect(removeApprovedComment(COMMENT_ID, "  Kurallara aykırı  ")).resolves.toEqual({
      ok: true,
    });
    expect(rpc).toHaveBeenCalledWith("review_product_comment", {
      p_comment_id: COMMENT_ID,
      p_decision: "rejected",
      p_reason: "Kurallara aykırı",
    });
  });

  it("boş gerekçe null gönderilir", async () => {
    rpc.mockResolvedValue({ data: "2026-12-19T10:00:00Z", error: null });
    await removeApprovedComment(COMMENT_ID, "   ");
    expect(rpc).toHaveBeenCalledWith("review_product_comment", {
      p_comment_id: COMMENT_ID,
      p_decision: "rejected",
      p_reason: null,
    });
  });

  it("Program Ekibi değilse RPC çağrılmaz", async () => {
    isProgramTeam.mockResolvedValue(false);
    await expect(removeApprovedComment(COMMENT_ID)).resolves.toEqual({
      ok: false,
      error: "Yorum kaldırma yetkin yok.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("girişsiz, geçersiz kimlik ya da 500'ü aşan gerekçede RPC çağrılmaz", async () => {
    await expect(removeApprovedComment("x")).resolves.toMatchObject({ ok: false });
    await expect(removeApprovedComment(COMMENT_ID, 5)).resolves.toMatchObject({ ok: false });
    await expect(removeApprovedComment(COMMENT_ID, "a".repeat(501))).resolves.toEqual({
      ok: false,
      error: "Gerekçe en fazla 500 karakter olabilir.",
    });
    getSessionUser.mockResolvedValue(null);
    await expect(removeApprovedComment(COMMENT_ID)).resolves.toEqual({
      ok: false,
      error: "Yorum için giriş yap.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("yetki okunamazsa genel hata döner", async () => {
    isProgramTeam.mockRejectedValue(new Error("db"));
    await expect(removeApprovedComment(COMMENT_ID)).resolves.toEqual({
      ok: false,
      error: "Yorum kaldırılamadı. Tekrar dene.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("yorum artık onaylı değilse (null) çakışma mesajı döner", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(removeApprovedComment(COMMENT_ID)).resolves.toEqual({
      ok: false,
      error: "Bu yorum artık yayında değil; sayfa yenilendi.",
    });
  });

  it.each([
    ["42501", "Yorum kaldırma yetkin yok."],
    ["22023", "Yorum isteği geçersiz."],
    ["XX000", "Yorum kaldırılamadı. Tekrar dene."],
  ])("RPC %s hatası eşlenir", async (code, error) => {
    rpc.mockResolvedValue({ data: null, error: { code, message: "x" } });
    await expect(removeApprovedComment(COMMENT_ID)).resolves.toEqual({ ok: false, error });
  });
});
