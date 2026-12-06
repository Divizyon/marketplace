import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPublicProductBySlug, listPublicProductLinks, listPublishedProducts } from "./queries";

vi.mock("server-only", () => ({}));

const limit = vi.fn();
const maybeSingle = vi.fn();
const query = {
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  order: vi.fn().mockReturnThis(),
  limit,
  maybeSingle,
};
const from = vi.fn(() => query);
const schema = vi.fn(() => ({ from }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ schema }) }));

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("vitrin okumaları", () => {
  it("listeyi public_products üzerinden yalnızca Yayında ve yayın tarihine göre okur", async () => {
    limit.mockResolvedValueOnce({ data: [], error: null });

    await expect(listPublishedProducts()).resolves.toEqual({ ok: true, data: [] });
    expect(schema).toHaveBeenCalledExactlyOnceWith("marketplace");
    expect(from).toHaveBeenCalledExactlyOnceWith("public_products");
    expect(query.select).toHaveBeenCalledExactlyOnceWith(
      "id, slug, name, summary, category, maturity",
    );
    expect(query.eq).toHaveBeenCalledExactlyOnceWith("status", "published");
    expect(query.order).toHaveBeenCalledExactlyOnceWith("published_at", { ascending: false });
    expect(limit).toHaveBeenCalledExactlyOnceWith(24);
  });

  it("arşivdeki ürünü public_products üzerinden doğrudan açar", async () => {
    maybeSingle.mockResolvedValueOnce({
      data: {
        id: PRODUCT_ID,
        name: "Ürün",
        summary: "Özet",
        description: "Açıklama",
        category: "Web",
        maturity: "beta",
        status: "archived",
        updated_at: "2026-12-06T12:00:00Z",
      },
      error: null,
    });

    await expect(getPublicProductBySlug("urun")).resolves.toMatchObject({
      ok: true,
      data: { kind: "found", productId: PRODUCT_ID, product: { isArchived: true } },
    });
    expect(from).toHaveBeenCalledExactlyOnceWith("public_products");
    expect(query.eq).toHaveBeenCalledExactlyOnceWith("slug", "urun");
    expect(query.select.mock.calls[0]?.[0]).not.toMatch(/rejection|owner|submitted/);
  });

  it("görünüm satır döndürmezse ürün bulunamadı sonucunu korur", async () => {
    maybeSingle.mockResolvedValueOnce({ data: null, error: null });

    await expect(getPublicProductBySlug("taslak")).resolves.toEqual({
      ok: true,
      data: { kind: "not_found" },
    });
  });

  it("yalnızca ürünün açık link alanlarını okur ve güvenli HTTPS adreslerini döndürür", async () => {
    query.order.mockResolvedValueOnce({
      data: [
        { link_type: "live_demo", title: "Demo", url: "https://example.com/demo" },
        { link_type: "source_code", title: "Kod", url: "http://example.com/code" },
        { link_type: "docs", title: "Kılavuz", url: "https://user@example.com/docs" },
        { link_type: "app_store", title: "Mağaza", url: "geçersiz adres" },
        { link_type: "play_store", title: null, url: "https://example.com/store" },
      ],
      error: null,
    });

    await expect(listPublicProductLinks(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: [{ linkType: "live_demo", title: "Demo", url: "https://example.com/demo" }],
    });
    expect(from).toHaveBeenCalledExactlyOnceWith("public_product_links");
    expect(query.select).toHaveBeenCalledExactlyOnceWith("link_type, title, url");
    expect(query.eq).toHaveBeenCalledExactlyOnceWith("product_id", PRODUCT_ID);
  });

  it("bağlantı okuma hatasında kullanıcıya genel hata döndürür", async () => {
    query.order.mockResolvedValueOnce({ data: null, error: { message: "veritabanı ayrıntısı" } });

    await expect(listPublicProductLinks(PRODUCT_ID)).resolves.toEqual({
      ok: false,
      error: "Bağlantılar şu an yüklenemiyor.",
    });
  });
});
