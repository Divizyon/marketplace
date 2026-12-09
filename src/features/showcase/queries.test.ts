import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getPublicProductBySlug,
  listPublicProductLinks,
  listPublishedProducts,
  listShowcaseFilterOptions,
} from "./queries";
import type { ShowcaseQuery } from "./types";

vi.mock("server-only", () => ({}));

// Zincirlenebilir sorgu taklidi: her adım kendini döner; detay `maybeSingle` ile çözülür.
// Liste `rpc` (list_public_products) ile tek çağrıdır.
const maybeSingle = vi.fn();
type Query = {
  select: (columns: string) => Query;
  eq: (column: string, value: unknown) => Query;
  in: (column: string, values: unknown[]) => Query;
  order: (column: string, options?: object) => Query;
};
const query = {
  select: vi.fn<Query["select"]>().mockReturnThis(),
  eq: vi.fn<Query["eq"]>().mockReturnThis(),
  in: vi.fn<Query["in"]>().mockReturnThis(),
  order: vi.fn().mockReturnThis(),
  maybeSingle,
};
const from = vi.fn(() => query);
const rpc = vi.fn();
const schema = vi.fn(() => ({ from, rpc }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ schema }) }));

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";

const EMPTY_QUERY: ShowcaseQuery = {
  q: "",
  category: [],
  maturity: [],
  platform: [],
  source: [],
  sort: "newest",
  page: 1,
};

const rows = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: String(i + 1),
    slug: `urun-${i + 1}`,
    name: `Ürün ${i + 1}`,
    summary: "",
    category: "",
    maturity: null,
  }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("listPublishedProducts", () => {
  it("varsayılanla list_public_products fonksiyonunu aramasız, filtresiz, en yeni sırayla çağırır", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await listPublishedProducts();

    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(rpc).toHaveBeenCalledExactlyOnceWith("list_public_products", {
      p_query: "",
      p_categories: [],
      p_maturities: [],
      p_platforms: [],
      p_sources: [],
      p_sort: "newest",
      p_limit: 13,
      p_offset: 0,
    });
    expect(from).not.toHaveBeenCalled();
  });

  it("arama metnini, filtreleri ve sıralamayı aynı çağrıda iletir (AC-3.4.1-01, AC-3.4.2-01)", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    const filters: ShowcaseQuery = {
      q: "İstanbul",
      category: ["web", "mobile"],
      maturity: ["beta"],
      platform: [],
      source: ["hackathon"],
      sort: "name",
      page: 1,
    };
    await listPublishedProducts(filters);

    expect(rpc).toHaveBeenCalledExactlyOnceWith("list_public_products", {
      p_query: "İstanbul",
      p_categories: ["web", "mobile"],
      p_maturities: ["beta"],
      p_platforms: [],
      p_sources: ["hackathon"],
      p_sort: "name",
      p_limit: 13,
      p_offset: 0,
    });
  });

  it("veritabanının alaka sırasını korur", async () => {
    rpc.mockResolvedValue({
      data: [
        { id: "2", slug: "ad-eslesmesi", name: "B", summary: "", category: "", maturity: null },
        {
          id: "1",
          slug: "aciklama-eslesmesi",
          name: "A",
          summary: "",
          category: "",
          maturity: null,
        },
      ],
      error: null,
    });

    const result = await listPublishedProducts({
      q: "harita",
      category: [],
      maturity: [],
      platform: [],
      source: [],
      sort: "name",
      page: 1,
    });
    expect(result.ok && result.data.products.map((p) => p.slug)).toEqual([
      "ad-eslesmesi",
      "aciklama-eslesmesi",
    ]);
  });

  it("boş alanları doldurur, kimliği ya da adresi olmayan satırı atlar", async () => {
    rpc.mockResolvedValue({
      data: [
        { id: "1", slug: "a", name: "A", summary: null, category: null, maturity: "beta" },
        { id: null, slug: "b", name: "B", summary: "", category: "", maturity: null },
        { id: "3", slug: null, name: "C", summary: "", category: "", maturity: null },
      ],
      error: null,
    });

    await expect(listPublishedProducts()).resolves.toEqual({
      ok: true,
      data: {
        products: [{ id: "1", slug: "a", name: "A", summary: "", category: "", maturity: "beta" }],
        hasNextPage: false,
      },
    });
  });

  it("sayfa için 12 kart ve bir fazlasını ister, offset sayfadan hesaplanır (AC-3.3.1-01)", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await listPublishedProducts({ ...EMPTY_QUERY, page: 3 });

    expect(rpc).toHaveBeenCalledExactlyOnceWith(
      "list_public_products",
      expect.objectContaining({ p_limit: 13, p_offset: 24 }),
    );
  });

  it("fazladan satır gelirse sonraki sayfa vardır; o satır listeye girmez", async () => {
    rpc.mockResolvedValue({ data: rows(13), error: null });
    const result = await listPublishedProducts();

    expect(result.ok && result.data.products).toHaveLength(12);
    expect(result.ok && result.data.products.at(-1)?.slug).toBe("urun-12");
    expect(result.ok && result.data.hasNextPage).toBe(true);
  });

  it("tam 12 satır gelirse sonraki sayfa yoktur", async () => {
    rpc.mockResolvedValue({ data: rows(12), error: null });
    const result = await listPublishedProducts();

    expect(result.ok && result.data.products).toHaveLength(12);
    expect(result.ok && result.data.hasNextPage).toBe(false);
  });

  it("veritabanı sınırını aşan sayfada sorgu atmadan boş sayfa döner", async () => {
    await expect(
      listPublishedProducts({ ...EMPTY_QUERY, page: Number.MAX_SAFE_INTEGER }),
    ).resolves.toEqual({ ok: true, data: { products: [], hasNextPage: false } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("hata olursa kullanıcı mesajı döner", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "permission denied" } });
    await expect(listPublishedProducts()).resolves.toEqual({
      ok: false,
      error: "Ürünler şu an yüklenemiyor.",
    });
  });
});

describe("listShowcaseFilterOptions", () => {
  it("dört sözlüğü sözlük sırasıyla okur ve seçeneklere çevirir", async () => {
    query.order
      .mockResolvedValueOnce({ data: [{ code: "web", label: "Web" }], error: null })
      .mockResolvedValueOnce({ data: [{ code: "beta", label: "Beta" }], error: null })
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [{ code: "hackathon", label: "Hackathon" }], error: null });

    await expect(listShowcaseFilterOptions()).resolves.toEqual({
      ok: true,
      data: {
        category: [{ value: "web", label: "Web" }],
        maturity: [{ value: "beta", label: "Beta" }],
        platform: [],
        source: [{ value: "hackathon", label: "Hackathon" }],
      },
    });
    expect(from.mock.calls).toEqual([
      ["categories"],
      ["maturity_levels"],
      ["platforms"],
      ["sources"],
    ]);
    expect(query.select).toHaveBeenCalledWith("code, label");
    expect(query.order).toHaveBeenCalledWith("position");
  });

  it("bir sözlük okunamazsa kullanıcı mesajı döner", async () => {
    query.order
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: null, error: { message: "permission denied" } })
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [], error: null });

    await expect(listShowcaseFilterOptions()).resolves.toEqual({
      ok: false,
      error: "Filtreler şu an yüklenemiyor.",
    });
  });
});

describe("getPublicProductBySlug", () => {
  const row = {
    id: PRODUCT_ID,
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
      "id, slug, name, summary, description, category, maturity, status, updated_at",
    );
    expect(query.eq).toHaveBeenCalledExactlyOnceWith("slug", "ornek");
  });

  it("Arşivlendi ürünü arşiv işaretiyle açar", async () => {
    maybeSingle.mockResolvedValue({ data: row, error: null });
    const result = await getPublicProductBySlug("ornek");
    expect(result).toMatchObject({
      ok: true,
      data: { kind: "found", productId: PRODUCT_ID, product: { isArchived: true } },
    });
  });

  it("kimliği olmayan satır detay ve bağlantı açmaz", async () => {
    maybeSingle.mockResolvedValue({ data: { ...row, id: null }, error: null });
    await expect(getPublicProductBySlug("ornek")).resolves.toEqual({
      ok: true,
      data: { kind: "not_found" },
    });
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

describe("listPublicProductLinks", () => {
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
