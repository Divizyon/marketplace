import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSessionUser, insert, deleteEq, from } = vi.hoisted(() => {
  const insert = vi.fn();
  const deleteEq = vi.fn();
  const from = vi.fn(() => ({ insert, delete: () => ({ eq: deleteEq }) }));
  return { getSessionUser: vi.fn(), insert, deleteEq, from };
});

vi.mock("@/lib/auth/session", () => ({ getSessionUser }));
vi.mock("./engagement-db", () => ({ engagementDb: async () => ({ from }) }));

const { setProductLike } = await import("./like-actions");

// Sentetik kimlik (repo public).
const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";

beforeEach(() => {
  vi.clearAllMocks();
  getSessionUser.mockResolvedValue({ id: "00000000-0000-4000-8000-0000000000aa" });
  insert.mockResolvedValue({ error: null });
  deleteEq.mockResolvedValue({ error: null });
});

describe("setProductLike (T-152)", () => {
  it("beğenir: yalnız product_id ekler, user_id göndermez", async () => {
    await expect(setProductLike(PRODUCT_ID, true)).resolves.toEqual({ ok: true, liked: true });
    expect(from).toHaveBeenCalledWith("product_likes");
    expect(insert).toHaveBeenCalledWith({ product_id: PRODUCT_ID });
  });

  it("geri alır: kendi satırını ürün kimliğiyle siler", async () => {
    await expect(setProductLike(PRODUCT_ID, false)).resolves.toEqual({ ok: true, liked: false });
    expect(deleteEq).toHaveBeenCalledWith("product_id", PRODUCT_ID);
    expect(insert).not.toHaveBeenCalled();
  });

  it("mükerrer tıklama: zaten beğenilmiş (23505) başarı sayılır, ikinci kayıt oluşmaz", async () => {
    insert.mockResolvedValue({ error: { code: "23505", message: "duplicate" } });
    await expect(setProductLike(PRODUCT_ID, true)).resolves.toEqual({ ok: true, liked: true });
  });

  it("girişsiz: veritabanına gitmez", async () => {
    getSessionUser.mockResolvedValue(null);
    await expect(setProductLike(PRODUCT_ID, true)).resolves.toMatchObject({
      ok: false,
      reason: "signin",
    });
    expect(from).not.toHaveBeenCalled();
  });

  it.each([
    ["uuid olmayan kimlik", "../etc", true],
    ["boolean olmayan durum", PRODUCT_ID, "true"],
    ["eksik kimlik", undefined, true],
  ])("geçersiz istek reddedilir: %s", async (_, id, liked) => {
    await expect(setProductLike(id, liked)).resolves.toMatchObject({
      ok: false,
      reason: "invalid",
    });
    expect(getSessionUser).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });

  it("Yayında olmayan ürün (RLS, 42501) anlaşılır hata döner", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    insert.mockResolvedValue({ error: { code: "42501", message: "rls" } });
    await expect(setProductLike(PRODUCT_ID, true)).resolves.toEqual({
      ok: false,
      reason: "unavailable",
      error: "Bu ürün şu an beğenilemiyor.",
    });
  });

  it("diğer veritabanı hataları genel hata döner", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    deleteEq.mockResolvedValue({ error: { code: "XX000", message: "boom" } });
    await expect(setProductLike(PRODUCT_ID, false)).resolves.toMatchObject({
      ok: false,
      reason: "failed",
    });
  });
});
