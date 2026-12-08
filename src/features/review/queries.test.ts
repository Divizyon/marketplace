import { beforeEach, describe, expect, it, vi } from "vitest";
import { list_published_products } from "./queries";

const { createClient, requireProgramTeam, get_last_published_at } = vi.hoisted(() => ({
  createClient: vi.fn(),
  requireProgramTeam: vi.fn(),
  get_last_published_at: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("./republish/queries", () => ({ get_last_published_at }));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));

const query = {
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  order: vi.fn(),
};
const from = vi.fn(() => query);
const schema = vi.fn(() => ({ from }));
const PRODUCT = {
  id: "00000000-0000-4000-8000-000000000024",
  name: "Örnek Ürün",
  slug: "ornek-urun",
  updated_at: "2026-12-05T10:00:00.123456+00:00",
  published_at: "2026-12-04T10:00:00+00:00",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireProgramTeam.mockResolvedValue(undefined);
  createClient.mockResolvedValue({ schema });
  query.order.mockResolvedValue({ data: [PRODUCT], error: null });
  get_last_published_at.mockResolvedValue({ ok: true, data: {} });
});

describe("list_published_products", () => {
  it("Program Ekibi için yalnızca yayımlanmış, silinmemiş ürünleri seçilen kolonlarla okur", async () => {
    await expect(list_published_products()).resolves.toEqual({
      ok: true,
      data: [{ ...PRODUCT, last_published_at: null }],
    });

    expect(requireProgramTeam).toHaveBeenCalledBefore(createClient);
    expect(schema).toHaveBeenCalledExactlyOnceWith("marketplace");
    expect(from).toHaveBeenCalledExactlyOnceWith("products");
    expect(query.select).toHaveBeenCalledExactlyOnceWith(
      "id, name, slug, updated_at, published_at",
    );
    expect(query.eq).toHaveBeenCalledWith("status", "published");
    expect(query.eq).toHaveBeenCalledWith("is_deleted", false);
    expect(query.order).toHaveBeenCalledWith("published_at", { ascending: false });
  });

  it("yetki kontrolü düşerse DB'ye gitmez", async () => {
    requireProgramTeam.mockRejectedValue(new Error("Program Ekibi yetkisi gerekiyor."));

    await expect(list_published_products()).rejects.toThrow("Program Ekibi yetkisi gerekiyor.");
    expect(createClient).not.toHaveBeenCalled();
  });

  it("sorgu hatasını boş listeden ayırır", async () => {
    query.order.mockResolvedValueOnce({ data: null, error: { message: "read error" } });
    query.order.mockResolvedValueOnce({ data: [], error: null });

    await expect(list_published_products()).resolves.toEqual({
      ok: false,
      error: "Yayındaki ürünler şu an yüklenemiyor.",
    });
    await expect(list_published_products()).resolves.toEqual({ ok: true, data: [] });
  });

  it("son yayın tarih-saatini son published kaydından ekler (T-026)", async () => {
    const LAST = "2026-12-08T12:30:00.5+00:00";
    get_last_published_at.mockResolvedValueOnce({ ok: true, data: { [PRODUCT.id]: LAST } });

    await expect(list_published_products()).resolves.toEqual({
      ok: true,
      data: [{ ...PRODUCT, published_at: PRODUCT.published_at, last_published_at: LAST }],
    });
    expect(get_last_published_at).toHaveBeenCalledExactlyOnceWith([PRODUCT.id]);
  });

  it("son yayın okunamazsa liste yine döner, son yayın null olur", async () => {
    get_last_published_at.mockResolvedValueOnce({ ok: false, error: "x" });

    await expect(list_published_products()).resolves.toEqual({
      ok: true,
      data: [{ ...PRODUCT, last_published_at: null }],
    });
  });
});
