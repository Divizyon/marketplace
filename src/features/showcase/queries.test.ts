import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPublicProductBySlug, listPublishedProducts } from "./queries";

vi.mock("server-only", () => ({}));

// Zincirlenebilir sorgu taklidi: her adım kendini döner; liste `limit`, detay `maybeSingle` ile çözülür.
const limit = vi.fn();
const maybeSingle = vi.fn();
type Query = {
  select: (columns: string) => Query;
  eq: (column: string, value: unknown) => Query;
  order: (column: string, options: object) => Query;
};
const query = {
  select: vi.fn<Query["select"]>().mockReturnThis(),
  eq: vi.fn<Query["eq"]>().mockReturnThis(),
  order: vi.fn<Query["order"]>().mockReturnThis(),
  limit,
  maybeSingle,
};
const from = vi.fn(() => query);
const schema = vi.fn(() => ({ from }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ schema }) }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("listPublishedProducts", () => {
  it("yalnızca public_products görünümünden, Yayında ürünleri en yeni yayın üstte okur", async () => {
    limit.mockResolvedValue({ data: [], error: null });
    await listPublishedProducts();

    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(from).toHaveBeenCalledExactlyOnceWith("public_products");
    expect(query.select).toHaveBeenCalledExactlyOnceWith(
      "id, slug, name, summary, category, maturity",
    );
    expect(query.eq).toHaveBeenCalledExactlyOnceWith("status", "published");
    expect(query.order).toHaveBeenCalledWith("published_at", { ascending: false });
  });

  it("boş alanları doldurur, kimliği ya da adresi olmayan satırı atlar", async () => {
    limit.mockResolvedValue({
      data: [
        { id: "1", slug: "a", name: "A", summary: null, category: null, maturity: "beta" },
        { id: null, slug: "b", name: "B", summary: "", category: "", maturity: null },
        { id: "3", slug: null, name: "C", summary: "", category: "", maturity: null },
      ],
      error: null,
    });

    await expect(listPublishedProducts()).resolves.toEqual({
      ok: true,
      data: [{ id: "1", slug: "a", name: "A", summary: "", category: "", maturity: "beta" }],
    });
  });

  it("hata olursa kullanıcı mesajı döner", async () => {
    limit.mockResolvedValue({ data: null, error: { message: "permission denied" } });
    await expect(listPublishedProducts()).resolves.toEqual({
      ok: false,
      error: "Ürünler şu an yüklenemiyor.",
    });
  });
});

describe("getPublicProductBySlug", () => {
  const row = {
    slug: "ornek",
    name: "Örnek",
    summary: "Özet",
    description: "Açıklama",
    category: "Web",
    maturity: "beta",
    status: "archived",
    updated_at: "2026-11-28T10:00:00Z",
  };

  it("public_products görünümünden slug ile okur, silinmişlik süzgeci eklemez", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    await getPublicProductBySlug("ornek");

    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(from).toHaveBeenCalledExactlyOnceWith("public_products");
    expect(query.select).toHaveBeenCalledExactlyOnceWith(
      "slug, name, summary, description, category, maturity, status, updated_at",
    );
    expect(query.eq).toHaveBeenCalledExactlyOnceWith("slug", "ornek");
  });

  it("Arşivlendi ürünü arşiv işaretiyle açar", async () => {
    maybeSingle.mockResolvedValue({ data: row, error: null });
    const result = await getPublicProductBySlug("ornek");
    expect(result.ok && result.data.kind === "found" && result.data.product.isArchived).toBe(true);
  });

  it("satır yoksa 404 sonucu döner", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(getPublicProductBySlug("yok")).resolves.toEqual({
      ok: true,
      data: { kind: "not_found" },
    });
  });

  it("hata olursa kullanıcı mesajı döner", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { message: "boom" } });
    await expect(getPublicProductBySlug("ornek")).resolves.toEqual({
      ok: false,
      error: "Ürün yüklenemedi.",
    });
  });
});
