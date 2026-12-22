import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import {
  getProductLabels,
  getPublicCoverImage,
  getPublicProductBySlug,
  getPublicSprintName,
  listPublicCoverUrls,
  listPublicGallery,
  listPublicProductLinks,
  listPublicProductMembers,
  listPublicProductTechnologies,
  listPublishedProducts,
  listShowcaseCategories,
  listPublishedCoverKeys,
  loadShowcaseDictionaries,
  signPublicCoverUrls,
  COVER_PREFETCH_LIMIT,
  fetchPeriodRows,
  toShowcaseProducts,
} from "./queries";
import type { ShowcaseQuery } from "./types";

vi.mock("server-only", () => ({}));

const signPublicStorageKeys = vi.fn();
vi.mock("@/shared/product-images/public-signed-urls", () => ({
  signPublicStorageKeys: (...args: unknown[]) => signPublicStorageKeys(...args),
}));

// Profil fotoğrafı imzası (T-114); kendi testi shared/participant-profile'dadır.
const signAvatarKeys = vi.fn();
vi.mock("@/shared/participant-profile/avatar-urls", () => ({
  signAvatarKeys: (...args: unknown[]) => signAvatarKeys(...args),
}));

// Liste RPC ile, ürün detayı ve kapak sorguları zincirlenebilir taklitle çalışır.
const limit = vi.fn();
const maybeSingle = vi.fn();
type Query = {
  select: (columns: string) => Query;
  eq: (column: string, value: unknown) => Query;
  in: (column: string, values: unknown[]) => Query;
  order: (column: string, options?: object) => Query;
  not: (column: string, operator: string, value: unknown) => Promise<unknown>;
};
const query = {
  select: vi.fn<Query["select"]>().mockReturnThis(),
  eq: vi.fn<Query["eq"]>().mockReturnThis(),
  in: vi.fn<Query["in"]>().mockReturnThis(),
  order: vi.fn().mockReturnThis(),
  // Dönem başına ürün sayısı sorgusu (loadShowcaseDictionaries) `not` ile biter.
  not: vi.fn<Query["not"]>(),
  limit,
  maybeSingle,
};
const from = vi.fn(() => query);
const rpc = vi.fn();
const schema = vi.fn(() => ({ from, rpc }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ schema }),
  createPublicClient: () => ({ schema }),
}));

// Dönem listesi ortak modülden gelir (T-093); kendi testleri oradadır.
const listPeriods = vi.fn();
vi.mock("@/shared/periods/queries", () => ({
  listPeriods: (...args: unknown[]) => listPeriods(...args),
}));

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";

const EMPTY_QUERY: ShowcaseQuery = {
  q: "",
  category: [],
  maturity: [],
  platform: [],
  source: [],
  technology: [],
  sprint: [],
  period: [],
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
  query.not.mockResolvedValue({ data: [], error: null });
  listPeriods.mockResolvedValue({ ok: true, data: [] });
  signAvatarKeys.mockResolvedValue(new Map());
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
      p_technologies: [],
      p_sprints: [],
      p_periods: [],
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
      technology: ["react", "next_js"],
      sprint: ["12", "7"],
      period: ["00000000-0000-4000-8000-0000000000a1"],
      sort: "name",
      page: 1,
    };
    await listPublishedProducts(filters);

    expect(rpc).toHaveBeenCalledExactlyOnceWith("list_public_products", {
      p_query: "İstanbul",
      p_categories: ["mobile", "web"],
      p_maturities: ["beta"],
      p_platforms: [],
      p_sources: ["hackathon"],
      p_technologies: ["next_js", "react"],
      p_sprints: [12, 7],
      p_periods: ["00000000-0000-4000-8000-0000000000a1"],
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
      technology: [],
      sprint: [],
      period: [],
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

  it("liste RPC'sindeki platform kodlarını mevcut filtre sözlüğünden sözlük sırasıyla eşler", async () => {
    const [first, second] = rows(2);
    rpc.mockResolvedValue({
      data: [
        { ...first, platform: "web", platforms: ["mobile", "web"] },
        { ...second, platform: "unknown", platforms: ["unknown"] },
      ],
      error: null,
    });

    const result = await listPublishedProducts(EMPTY_QUERY, [
      { value: "web", label: "Web" },
      { value: "mobile", label: "Mobil" },
    ]);

    expect(result.ok && result.data.products.map((product) => product.platforms)).toEqual([
      [
        { code: "web", label: "Web" },
        { code: "mobile", label: "Mobil" },
      ],
      undefined,
    ]);
    expect(from).not.toHaveBeenCalled();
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

describe("fetchPeriodRows (dönem bölümü, 21 Ara kararı)", () => {
  const D1 = "00000000-0000-4000-8000-0000000000d1";

  it("dönemin tamamını 100'lük partilerle okur; seçimdeki dönem yerine bu dönem gider", async () => {
    rpc
      .mockResolvedValueOnce({ data: rows(100), error: null })
      .mockResolvedValueOnce({ data: rows(3), error: null });

    const result = await fetchPeriodRows(
      { ...EMPTY_QUERY, category: ["web"], period: ["baska"], sort: "name", page: 4 },
      D1,
    );

    expect(result.ok && result.data).toHaveLength(103);
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenNthCalledWith(
      1,
      "list_public_products",
      expect.objectContaining({
        p_categories: ["web"],
        p_periods: [D1],
        p_sort: "name",
        p_limit: 100,
        p_offset: 0,
      }),
    );
    expect(rpc).toHaveBeenNthCalledWith(
      2,
      "list_public_products",
      expect.objectContaining({ p_limit: 100, p_offset: 100 }),
    );
  });

  it("parti dolmazsa tek sorgu atar; hata olursa kullanıcı mesajı döner", async () => {
    rpc.mockResolvedValueOnce({ data: rows(5), error: null });
    await fetchPeriodRows(EMPTY_QUERY, D1);
    expect(rpc).toHaveBeenCalledTimes(1);

    rpc.mockResolvedValueOnce({ data: null, error: { message: "permission denied" } });
    await expect(fetchPeriodRows(EMPTY_QUERY, D1)).resolves.toEqual({
      ok: false,
      error: "Ürünler şu an yüklenemiyor.",
    });
  });

  it("dönem bölümünün kartları 12 ile sınırlı değildir", () => {
    const many = rows(30) as unknown as Parameters<typeof toShowcaseProducts>[0];
    expect(toShowcaseProducts(many)).toHaveLength(30);
  });
});

describe("listShowcaseCategories", () => {
  it("kategori sözlüğünü ortak kaynaktan, sözlük sırasıyla okur ve seçeneklere çevirir", async () => {
    query.order.mockResolvedValueOnce({
      data: [
        { code: "web", label: "Web" },
        { code: "mobile", label: "Mobil" },
      ],
      error: null,
    });

    await expect(listShowcaseCategories()).resolves.toEqual({
      ok: true,
      data: [
        { value: "web", label: "Web" },
        { value: "mobile", label: "Mobil" },
      ],
    });
    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(from).toHaveBeenCalledExactlyOnceWith("categories");
    expect(query.select).toHaveBeenCalledWith("code, label, unit, is_active");
    expect(query.order).toHaveBeenCalledExactlyOnceWith("position");
  });

  it("boş sözlükte boş liste döner", async () => {
    query.order.mockResolvedValueOnce({ data: null, error: null });
    await expect(listShowcaseCategories()).resolves.toEqual({ ok: true, data: [] });
  });

  it("hatada ayrıntıyı kaydeder, kullanıcıya genel mesaj döner", async () => {
    const failure = { data: null, error: { message: "bağlantı yok" } };
    query.order.mockResolvedValueOnce(failure).mockResolvedValueOnce(failure);
    await expect(listShowcaseCategories()).resolves.toEqual({
      ok: false,
      error: "Kategoriler şu an yüklenemiyor.",
    });
    expect(console.error).toHaveBeenCalledWith("[units] listUnitCategories:", "bağlantı yok");
  });
});

describe("loadShowcaseDictionaries", () => {
  /** Yalnız istemciye giden filtre seçenekleri; dönem eşleşmesi ayrı testte. */
  const listShowcaseFilterOptions = async () => {
    const loaded = await loadShowcaseDictionaries();
    return loaded.ok ? { ok: true, data: loaded.data.options } : loaded;
  };

  /** Beş boş sözlük ve boş sprint listesi (sprint sorgusu iki sıralama alır). */
  function emptyDictionariesAndSprints() {
    for (let i = 0; i < 4; i++) query.order.mockResolvedValueOnce({ data: [], error: null });
    query.order.mockReturnValueOnce(query).mockResolvedValueOnce({ data: [], error: null });
    query.order.mockResolvedValueOnce({ data: [], error: null });
  }

  it("beş sözlüğü sözlük sırasıyla, sprintleri en yeniden eskiye okur ve seçeneklere çevirir", async () => {
    query.order
      .mockResolvedValueOnce({ data: [{ code: "beta", label: "Beta" }], error: null })
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [{ code: "hackathon", label: "Hackathon" }], error: null })
      .mockResolvedValueOnce({ data: [{ code: "react", label: "React" }], error: null })
      // Sprint sorgusu iki sıralama alır: ilki zinciri sürdürür, ikincisi sonucu verir.
      .mockReturnValueOnce(query)
      .mockResolvedValueOnce({
        data: [
          { id: 12, name: "Sprint 3" },
          { id: null, name: "Kimliksiz" },
          { id: 13, name: null },
          { id: 7, name: "Sprint 2" },
        ],
        error: null,
      })
      .mockResolvedValueOnce({ data: [{ code: "web", label: "Web" }], error: null });

    await expect(listShowcaseFilterOptions()).resolves.toEqual({
      ok: true,
      data: {
        category: [{ value: "web", label: "Web" }],
        maturity: [{ value: "beta", label: "Beta" }],
        platform: [],
        source: [{ value: "hackathon", label: "Hackathon" }],
        technology: [{ value: "react", label: "React" }],
        sprint: [
          { value: "12", label: "Sprint 3" },
          { value: "7", label: "Sprint 2" },
        ],
        period: [],
      },
    });
    expect(from.mock.calls).toEqual([
      ["maturity_levels"],
      ["platforms"],
      ["sources"],
      ["technologies"],
      ["public_showcase_sprints"],
      ["public_products"],
      ["categories"],
    ]);
    expect(query.select).toHaveBeenCalledWith("code, label");
    expect(query.select).toHaveBeenCalledWith("id, name");
    expect(query.order).toHaveBeenCalledWith("position");
    expect(query.order.mock.calls.slice(4, 6)).toEqual([
      ["starts_on", { ascending: false }],
      ["id", { ascending: false }],
    ]);
  });

  it("dönemleri en yeniden eskiye, Yayında ürün sayısıyla verir; ürünü olmayanı gizler (T-095)", async () => {
    emptyDictionariesAndSprints();
    listPeriods.mockResolvedValue({
      ok: true,
      data: [
        {
          id: "00000000-0000-4000-8000-0000000000a1",
          name: "2026",
          starts_on: "2026-01-01",
          ends_on: "2026-12-31",
          is_current: true,
        },
        {
          id: "00000000-0000-4000-8000-0000000000a2",
          name: "2025",
          starts_on: "2025-01-01",
          ends_on: "2025-12-31",
          is_current: false,
        },
        {
          id: "00000000-0000-4000-8000-0000000000a3",
          name: "2024",
          starts_on: "2024-01-01",
          ends_on: "2024-12-31",
          is_current: false,
        },
      ],
    });
    query.not.mockResolvedValue({
      data: [
        { period_id: "00000000-0000-4000-8000-0000000000a2" },
        { period_id: "00000000-0000-4000-8000-0000000000a1" },
        { period_id: "00000000-0000-4000-8000-0000000000a2" },
        { period_id: null },
        { period_id: "silinmis-donem" },
      ],
      error: null,
    });

    const result = await listShowcaseFilterOptions();

    expect(result.ok && result.data.period).toEqual([
      { value: "00000000-0000-4000-8000-0000000000a1", label: "2026", count: 1 },
      { value: "00000000-0000-4000-8000-0000000000a2", label: "2025", count: 2 },
    ]);
    expect(query.select).toHaveBeenCalledWith("id, period_id");
    expect(query.eq).toHaveBeenCalledWith("status", "published");
    expect(query.not).toHaveBeenCalledWith("period_id", "is", null);
  });

  it("Yayında ürünlerin dönem etiketini aynı satırlardan çıkarır (AC-6.3.3-01, TS-F3.4-012)", async () => {
    emptyDictionariesAndSprints();
    listPeriods.mockResolvedValue({
      ok: true,
      data: [
        {
          id: "00000000-0000-4000-8000-0000000000a1",
          name: " 2026 Güz ",
          starts_on: "2026-09-01",
          ends_on: "2026-12-31",
          is_current: true,
        },
        {
          id: "00000000-0000-4000-8000-0000000000a2",
          name: "   ",
          starts_on: "2025-01-01",
          ends_on: "2025-12-31",
          is_current: false,
        },
      ],
    });
    query.not.mockResolvedValue({
      data: [
        { id: "u1", period_id: "00000000-0000-4000-8000-0000000000a1" },
        // Adı boş dönem ve silinmiş dönem etiketlenmez.
        { id: "u2", period_id: "00000000-0000-4000-8000-0000000000a2" },
        { id: "u3", period_id: "silinmis-donem" },
        { id: null, period_id: "00000000-0000-4000-8000-0000000000a1" },
      ],
      error: null,
    });

    const loaded = await loadShowcaseDictionaries();

    expect(loaded.ok && [...loaded.data.productPeriods]).toEqual([
      [
        "u1",
        // Dönem etiketi düz metindir: adres yok (21 Ara kararı).
        { name: "2026 Güz" },
      ],
    ]);
    // Dönem etiketi için ayrı sorgu yok: yalnız sözlükler, sprintler ve dönem sayısı sorgusu.
    expect(from).toHaveBeenCalledTimes(7);
  });

  it("dönemler ya da sayıları okunamazsa kullanıcı mesajı döner (T-095)", async () => {
    emptyDictionariesAndSprints();
    listPeriods.mockResolvedValue({ ok: false, error: "Dönem listesi şu an okunamadı." });
    await expect(listShowcaseFilterOptions()).resolves.toEqual({
      ok: false,
      error: "Filtreler şu an yüklenemiyor.",
    });

    emptyDictionariesAndSprints();
    listPeriods.mockResolvedValue({ ok: true, data: [] });
    query.not.mockResolvedValue({ data: null, error: { message: "permission denied" } });
    await expect(listShowcaseFilterOptions()).resolves.toEqual({
      ok: false,
      error: "Filtreler şu an yüklenemiyor.",
    });
  });

  it("sprintler okunamazsa kullanıcı mesajı döner", async () => {
    for (let i = 0; i < 4; i++) query.order.mockResolvedValueOnce({ data: [], error: null });
    query.order
      .mockReturnValueOnce(query)
      .mockResolvedValueOnce({ data: null, error: { message: "permission denied" } })
      .mockResolvedValueOnce({ data: [], error: null });

    await expect(listShowcaseFilterOptions()).resolves.toEqual({
      ok: false,
      error: "Filtreler şu an yüklenemiyor.",
    });
  });

  it("bir sözlük okunamazsa kullanıcı mesajı döner", async () => {
    query.order
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: null, error: { message: "permission denied" } })
      .mockResolvedValueOnce({ data: [], error: null })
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
    platform: "web",
    partner_id: null,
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
      "id, slug, name, summary, description, category, platform, platforms, partner_id, maturity, status, updated_at, video_url, support_email",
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

describe("listPublicGallery", () => {
  it("public_product_images'tan galeriyi kayıtlı sırayla okur ve imzalar", async () => {
    query.order.mockResolvedValueOnce({
      data: [
        { storage_key: "p/1.jpg", position: 1 },
        { storage_key: null, position: 2 },
        { storage_key: "p/3.jpg", position: 3 },
      ],
      error: null,
    });
    signPublicStorageKeys.mockResolvedValueOnce(
      new Map([
        ["p/1.jpg", "https://imza.test/1"],
        ["p/3.jpg", null],
      ]),
    );

    await expect(listPublicGallery(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: [
        { id: "p/1.jpg", url: "https://imza.test/1" },
        { id: "p/3.jpg", url: null },
      ],
    });
    expect(from).toHaveBeenCalledExactlyOnceWith("public_product_images");
    expect(query.select).toHaveBeenCalledExactlyOnceWith("storage_key, position");
    expect(query.eq).toHaveBeenCalledWith("product_id", PRODUCT_ID);
    expect(query.eq).toHaveBeenCalledWith("kind", "gallery");
    expect(query.order).toHaveBeenCalledWith("position", { ascending: true });
    expect(signPublicStorageKeys).toHaveBeenCalledWith(["p/1.jpg", "p/3.jpg"]);
  });

  it("okuma hatasında imza üretmez, kullanıcıya genel hata döner", async () => {
    query.order.mockResolvedValueOnce({ data: null, error: { message: "veritabanı ayrıntısı" } });

    await expect(listPublicGallery(PRODUCT_ID)).resolves.toEqual({
      ok: false,
      error: "Görseller şu an yüklenemiyor.",
    });
    expect(signPublicStorageKeys).not.toHaveBeenCalled();
  });
});

describe("listPublicCoverUrls (AC-3.3.1-02)", () => {
  // Dev'deki "in" taklidi zincir için tiplidir; burada zincirin son adımı olarak sonuç döner.
  const inAsResult = query.in as unknown as ReturnType<typeof vi.fn>;
  const SECOND_ID = "00000000-0000-4000-8000-000000000002";
  const THIRD_ID = "00000000-0000-4000-8000-000000000003";

  it("sayfadaki ürünlerin kapaklarını tek sorguda okur ve tek çağrıda imzalar", async () => {
    inAsResult.mockResolvedValueOnce({
      data: [
        { product_id: PRODUCT_ID, storage_key: "p1/kapak.webp" },
        { product_id: SECOND_ID, storage_key: "p2/kapak.jpg" },
      ],
      error: null,
    });
    signPublicStorageKeys.mockResolvedValueOnce(
      new Map([
        ["p1/kapak.webp", "https://imza.test/1"],
        ["p2/kapak.jpg", null],
      ]),
    );

    const result = await listPublicCoverUrls([PRODUCT_ID, SECOND_ID, THIRD_ID]);

    expect(result.ok && [...result.data]).toEqual([
      [PRODUCT_ID, "https://imza.test/1"],
      // İmzası üretilemeyen kapak yer tutucuya düşer.
      [SECOND_ID, null],
      // Kapağı olmayan ürün de yer tutucuya düşer.
      [THIRD_ID, null],
    ]);
    expect(from).toHaveBeenCalledExactlyOnceWith("public_product_images");
    expect(query.select).toHaveBeenCalledExactlyOnceWith("product_id, storage_key");
    expect(query.eq).toHaveBeenCalledWith("kind", "cover");
    expect(query.in).toHaveBeenCalledWith("product_id", [PRODUCT_ID, SECOND_ID, THIRD_ID]);
    expect(signPublicStorageKeys).toHaveBeenCalledExactlyOnceWith([
      "p1/kapak.webp",
      "p2/kapak.jpg",
    ]);
  });

  it("boş sayfada sorgu ve imza üretmez", async () => {
    const result = await listPublicCoverUrls([]);

    expect(result.ok && result.data.size).toBe(0);
    expect(from).not.toHaveBeenCalled();
    expect(signPublicStorageKeys).not.toHaveBeenCalled();
  });

  it("okuma hatasında imza üretmez, ayrıntı vermeyen hata döner", async () => {
    inAsResult.mockResolvedValueOnce({ data: null, error: { message: "veritabanı ayrıntısı" } });

    await expect(listPublicCoverUrls([PRODUCT_ID])).resolves.toEqual({
      ok: false,
      error: "Kapak görselleri şu an yüklenemiyor.",
    });
    expect(signPublicStorageKeys).not.toHaveBeenCalled();
  });
});

describe("listPublishedCoverKeys ve signPublicCoverUrls (AC-3.4.2-02, TS-F3.4-012)", () => {
  const SECOND_ID = "00000000-0000-4000-8000-000000000002";
  const THIRD_ID = "00000000-0000-4000-8000-000000000003";

  it("kapak anahtarlarını ürün kimliği beklemeden, sınırlı tek sorguda okur", async () => {
    limit.mockResolvedValueOnce({
      data: [
        { product_id: PRODUCT_ID, storage_key: "p1/kapak.webp" },
        { product_id: PRODUCT_ID, storage_key: "p1/ikinci.webp" },
        { product_id: SECOND_ID, storage_key: null },
        { product_id: null, storage_key: "sahipsiz.webp" },
      ],
      error: null,
    });

    const keys = await listPublishedCoverKeys();

    expect(keys.ok && [...keys.data]).toEqual([[PRODUCT_ID, "p1/kapak.webp"]]);
    expect(from).toHaveBeenCalledExactlyOnceWith("public_product_images");
    expect(query.select).toHaveBeenCalledExactlyOnceWith("product_id, storage_key");
    expect(query.eq).toHaveBeenCalledWith("kind", "cover");
    expect(query.in).not.toHaveBeenCalled();
    expect(limit).toHaveBeenCalledWith(COVER_PREFETCH_LIMIT);
  });

  it("sınıra ulaşan sonuç eksik sayılır, çağıran sayfa bazlı okumaya döner", async () => {
    limit.mockResolvedValueOnce({
      data: Array.from({ length: COVER_PREFETCH_LIMIT }, (_, i) => ({
        product_id: `u${i}`,
        storage_key: `u${i}/kapak.webp`,
      })),
      error: null,
    });

    await expect(listPublishedCoverKeys()).resolves.toMatchObject({ ok: false });
  });

  it("okuma hatasında ayrıntı vermeyen hata döner", async () => {
    limit.mockResolvedValueOnce({ data: null, error: { message: "veritabanı ayrıntısı" } });

    await expect(listPublishedCoverKeys()).resolves.toEqual({
      ok: false,
      error: "Kapak görselleri şu an yüklenemiyor.",
    });
  });

  it("yalnız sayfadaki ürünlerin kapaklarını tek çağrıda imzalar", async () => {
    signPublicStorageKeys.mockResolvedValueOnce(
      new Map([
        ["p1/kapak.webp", "https://imza.test/1"],
        ["p2/kapak.jpg", null],
      ]),
    );
    const keys = new Map([
      [PRODUCT_ID, "p1/kapak.webp"],
      [SECOND_ID, "p2/kapak.jpg"],
      ["sayfada-yok", "baska/kapak.webp"],
    ]);

    const covers = await signPublicCoverUrls([PRODUCT_ID, SECOND_ID, THIRD_ID], keys);

    expect([...covers]).toEqual([
      [PRODUCT_ID, "https://imza.test/1"],
      [SECOND_ID, null],
      [THIRD_ID, null],
    ]);
    expect(signPublicStorageKeys).toHaveBeenCalledExactlyOnceWith([
      "p1/kapak.webp",
      "p2/kapak.jpg",
    ]);
    expect(from).not.toHaveBeenCalled();
  });

  it("boş sayfada imza üretmez", async () => {
    await expect(signPublicCoverUrls([], new Map())).resolves.toEqual(new Map());
    expect(signPublicStorageKeys).not.toHaveBeenCalled();
  });
});

describe("getPublicCoverImage", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  function coverRow(storage_key: string | null) {
    limit.mockResolvedValueOnce({ data: storage_key ? [{ storage_key }] : [], error: null });
  }

  it("kapağı public_product_images'tan okur, sunucuda çekip baytlarını döndürür", async () => {
    coverRow("p/kapak.webp");
    signPublicStorageKeys.mockResolvedValueOnce(new Map([["p/kapak.webp", "https://imza.test/k"]]));
    fetchMock.mockResolvedValueOnce(
      new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/webp" } }),
    );

    const result = await getPublicCoverImage(PRODUCT_ID);

    expect(result.ok && result.data?.contentType).toBe("image/webp");
    expect(result.ok && result.data && new Uint8Array(result.data.body)).toEqual(
      new Uint8Array([1, 2, 3]),
    );
    expect(from).toHaveBeenCalledExactlyOnceWith("public_product_images");
    expect(query.eq).toHaveBeenCalledWith("product_id", PRODUCT_ID);
    expect(query.eq).toHaveBeenCalledWith("kind", "cover");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://imza.test/k",
      expect.objectContaining({ cache: "no-store", redirect: "error" }),
    );
  });

  it("kapak yoksa ya da imzalanamazsa null döner, görsel çekilmez", async () => {
    coverRow(null);
    await expect(getPublicCoverImage(PRODUCT_ID)).resolves.toEqual({ ok: true, data: null });

    coverRow("p/k.jpg");
    signPublicStorageKeys.mockResolvedValueOnce(new Map([["p/k.jpg", null]]));
    await expect(getPublicCoverImage(PRODUCT_ID)).resolves.toEqual({ ok: true, data: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("görsel olmayan ya da başarısız yanıtta hata döner", async () => {
    coverRow("p/k.jpg");
    signPublicStorageKeys.mockResolvedValueOnce(new Map([["p/k.jpg", "https://imza.test/k"]]));
    fetchMock.mockResolvedValueOnce(
      new Response("<html>", { headers: { "content-type": "text/html" } }),
    );
    await expect(getPublicCoverImage(PRODUCT_ID)).resolves.toMatchObject({ ok: false });

    coverRow("p/k.jpg");
    signPublicStorageKeys.mockResolvedValueOnce(new Map([["p/k.jpg", "https://imza.test/k"]]));
    fetchMock.mockRejectedValueOnce(new Error("zaman aşımı"));
    await expect(getPublicCoverImage(PRODUCT_ID)).resolves.toMatchObject({ ok: false });
  });

  it("okuma hatasında imza üretmez", async () => {
    limit.mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    await expect(getPublicCoverImage(PRODUCT_ID)).resolves.toEqual({
      ok: false,
      error: "Kapak görseli şu an yüklenemiyor.",
    });
    expect(signPublicStorageKeys).not.toHaveBeenCalled();
  });
});

describe("getProductLabels", () => {
  it("kategori ve platform etiketlerini, partner adını sözlüklerden okur", async () => {
    maybeSingle.mockResolvedValueOnce({ data: { name: "Örnek Partner" }, error: null });
    (query.order as unknown as Mock).mockResolvedValueOnce({
      data: [
        { code: "web", label: "Web" },
        { code: "mobile", label: "Mobil" },
      ],
      error: null,
    });

    query.order.mockResolvedValueOnce({ data: [{ code: "web", label: " Web " }], error: null });
    await expect(getProductLabels("web", ["mobile", "web"], "partner-1")).resolves.toEqual({
      category: "Web",
      platforms: ["Web", "Mobil"],
      partner: "Örnek Partner",
    });
    expect(from).toHaveBeenCalledWith("categories");
    expect(from).toHaveBeenCalledWith("platforms");
    expect(from).toHaveBeenCalledWith("partners");
    expect(query.eq).not.toHaveBeenCalledWith("code", "web");
    expect(query.order).toHaveBeenCalledWith("position");
    expect(query.eq).toHaveBeenCalledWith("id", "partner-1");
  });

  it("değer yoksa sözlüğe gitmez", async () => {
    await expect(getProductLabels(null, [], null)).resolves.toEqual({
      category: null,
      platforms: [],
      partner: null,
    });
    expect(from).not.toHaveBeenCalled();
  });

  it("kategori sözlüğü okunup kod eşleşmezse Diğer döner", async () => {
    query.order.mockResolvedValueOnce({ data: [], error: null });

    await expect(getProductLabels("unknown", [], null)).resolves.toEqual({
      category: "Diğer",
      platforms: [],
      partner: null,
    });
  });

  it("yalnız kategori sözlüğü okunamazsa Diğer veya kısmi sonuç döndürmez", async () => {
    maybeSingle.mockResolvedValueOnce({ data: { name: "Örnek Partner" }, error: null });
    const failure = { data: null, error: { message: "boom" } };
    // Hem birimli sorgu hem de yalnız kod ve etiket okuyan ikinci deneme başarısız.
    query.order.mockResolvedValueOnce(failure).mockResolvedValueOnce(failure);

    await expect(getProductLabels("web", [], "partner-1")).resolves.toEqual({
      category: null,
      platforms: [],
      partner: null,
    });
  });

  it("sözlük okunamazsa etiketi boş bırakır, hata fırlatmaz", async () => {
    query.order.mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    query.order.mockResolvedValueOnce({ data: [], error: null });

    await expect(getProductLabels("web", ["web"], null)).resolves.toEqual({
      category: null,
      platforms: [],
      partner: null,
    });
  });
});

describe("listPublicProductTechnologies (AC-3.1.1-02, TS-F3.1-004)", () => {
  it("ürünün teknoloji kodlarını sözlük sırasıyla okunur adlara çevirir", async () => {
    // public_product_technologies sorgusu eq ile, technologies sözlüğü order ile biter.
    (query.eq as unknown as Mock).mockResolvedValueOnce({
      data: [
        { technology_code: "react" },
        { technology_code: "postgres" },
        { technology_code: "bilinmeyen" },
        { technology_code: null },
      ],
      error: null,
    });
    query.order.mockResolvedValueOnce({
      data: [
        { code: "postgres", label: "PostgreSQL" },
        { code: "python", label: "Python" },
        { code: "react", label: " React " },
      ],
      error: null,
    });

    await expect(listPublicProductTechnologies(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: ["PostgreSQL", "React"],
    });
    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(from).toHaveBeenCalledWith("public_product_technologies");
    expect(from).toHaveBeenCalledWith("technologies");
    expect(query.select).toHaveBeenCalledWith("technology_code");
    expect(query.eq).toHaveBeenCalledWith("product_id", PRODUCT_ID);
    expect(query.order).toHaveBeenCalledWith("position");
  });

  it("sözlük okunamazsa iç kodu göstermez, genel hata döndürür", async () => {
    (query.eq as unknown as Mock).mockResolvedValueOnce({
      data: [{ technology_code: "react" }],
      error: null,
    });
    query.order.mockResolvedValueOnce({ data: null, error: { message: "permission denied" } });

    await expect(listPublicProductTechnologies(PRODUCT_ID)).resolves.toEqual({
      ok: false,
      error: "Teknoloji etiketleri şu an yüklenemiyor.",
    });
  });
});

describe("listPublicProductLinks", () => {
  // Sorgular `Promise.all` sırasıyla çözülür: önce bağlantılar, sonra `link_types` sözlüğü.
  const LINK_TYPE_ROWS = {
    data: [
      { code: "live_demo", label: "Canlı Demo" },
      { code: "app_store", label: "App Store" },
      { code: "docs", label: "Dokümantasyon" },
    ],
    error: null,
  };

  it("yalnızca ürünün açık link alanlarını okur ve güvenli HTTPS adreslerini döndürür", async () => {
    query.order
      .mockResolvedValueOnce({
        data: [
          { link_type: "live_demo", title: "Demo", url: "https://example.com/demo" },
          { link_type: "source_code", title: "Kod", url: "http://example.com/code" },
          { link_type: "docs", title: "Kılavuz", url: "https://user@example.com/docs" },
          { link_type: "app_store", title: "Mağaza", url: "geçersiz adres" },
          { link_type: "play_store", title: null, url: "https://example.com/store" },
          { link_type: "bilinmeyen", title: "Diğer", url: "https://example.com/diger" },
        ],
        error: null,
      })
      .mockResolvedValueOnce(LINK_TYPE_ROWS);

    await expect(listPublicProductLinks(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: [
        {
          link_type: "live_demo",
          label: "Canlı Demo",
          title: "Demo",
          url: "https://example.com/demo",
        },
      ],
    });
    expect(from).toHaveBeenNthCalledWith(1, "public_product_links");
    expect(from).toHaveBeenNthCalledWith(2, "link_types");
    expect(query.select).toHaveBeenNthCalledWith(1, "link_type, title, url");
    expect(query.select).toHaveBeenNthCalledWith(2, "code, label");
    expect(query.eq).toHaveBeenCalledExactlyOnceWith("product_id", PRODUCT_ID);
  });

  it("bağlantıları tür sırasıyla, sözlük etiketiyle döndürür (AC-3.2.1-01)", async () => {
    query.order
      .mockResolvedValueOnce({
        data: [
          { link_type: "docs", title: "Kılavuz", url: "https://example.com/docs" },
          { link_type: "app_store", title: "iOS", url: "https://example.com/ios" },
          { link_type: "live_demo", title: "Dene", url: "https://example.com/demo" },
        ],
        error: null,
      })
      .mockResolvedValueOnce(LINK_TYPE_ROWS);

    const result = await listPublicProductLinks(PRODUCT_ID);
    expect(result.ok && result.data.map((link) => [link.link_type, link.label])).toEqual([
      ["live_demo", "Canlı Demo"],
      ["app_store", "App Store"],
      ["docs", "Dokümantasyon"],
    ]);
  });

  it("sözlük okunamazsa başlığı etiket yapar, detayı bozmaz", async () => {
    query.order
      .mockResolvedValueOnce({
        data: [{ link_type: "live_demo", title: "Dene", url: "https://example.com/demo" }],
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: { message: "permission denied" } });

    await expect(listPublicProductLinks(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: [
        { link_type: "live_demo", label: "Dene", title: "Dene", url: "https://example.com/demo" },
      ],
    });
  });

  it("bağlantı okuma hatasında kullanıcıya genel hata döndürür", async () => {
    query.order
      .mockResolvedValueOnce({ data: null, error: { message: "veritabanı ayrıntısı" } })
      .mockResolvedValueOnce(LINK_TYPE_ROWS);

    await expect(listPublicProductLinks(PRODUCT_ID)).resolves.toEqual({
      ok: false,
      error: "Bağlantılar şu an yüklenemiyor.",
    });
  });
});

describe("listPublicProductMembers (AC-3.2.1-03, T-090 · AC-6.2.3-03, T-114 · AC-7.1.4)", () => {
  const ADA = "00000000-0000-4000-8000-0000000000aa";
  const CAN = "00000000-0000-4000-8000-0000000000bb";

  it("rolü, profili açık üyenin adını, fotoğrafını ve başlığını, izinli display_name'i okur", async () => {
    query.order.mockResolvedValueOnce({
      data: [
        { role_label: "Frontend", display_name: null, avatar_url: null },
        { role_label: " Backend ", display_name: " Deniz Kaya ", avatar_url: null },
        { role_label: null, display_name: null, avatar_url: null },
        {
          role_label: "Tasarım",
          display_name: null,
          profile_user_id: ADA,
          name: " Ada ",
          surname: "Yılmaz",
          avatar_url: `${ADA}/foto.jpg`,
        },
        {
          role_label: "Backend",
          display_name: null,
          profile_user_id: CAN,
          name: "Can",
          surname: "Demir",
          avatar_url: null,
        },
      ],
      error: null,
    });
    (query.in as unknown as Mock).mockResolvedValueOnce({
      data: [
        { user_id: ADA, headline: " Ürün tasarımcısı " },
        { user_id: CAN, headline: null },
      ],
      error: null,
    });
    signAvatarKeys.mockResolvedValueOnce(
      new Map([[`${ADA}/foto.jpg`, "https://example.invalid/ada"]]),
    );

    await expect(listPublicProductMembers(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: [
        { name: null, project_role_label: "Frontend" },
        { name: "Deniz Kaya", project_role_label: "Backend" },
        { name: null, project_role_label: null },
        {
          user_id: ADA,
          profile_href: `/participants/${ADA}`,
          photo_url: "https://example.invalid/ada",
          headline: "Ürün tasarımcısı",
          name: "Ada Yılmaz",
          project_role_label: "Tasarım",
        },
        {
          user_id: CAN,
          profile_href: `/participants/${CAN}`,
          photo_url: null,
          headline: null,
          name: "Can Demir",
          project_role_label: "Backend",
        },
      ],
    });
    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(from).toHaveBeenNthCalledWith(1, "public_product_members");
    expect(query.select).toHaveBeenNthCalledWith(
      1,
      "role_label, display_name, profile_user_id, name, surname, avatar_url",
    );
    expect(query.eq).toHaveBeenCalledExactlyOnceWith("product_id", PRODUCT_ID);
    // Başlık yalnız profili açık üyeler için okunur; fotoğraf yalnız onların anahtarıyla imzalanır.
    expect(from).toHaveBeenNthCalledWith(2, "public_profiles");
    expect(query.select).toHaveBeenNthCalledWith(2, "user_id, headline");
    expect(query.in).toHaveBeenCalledExactlyOnceWith("user_id", [ADA, CAN]);
    expect(signAvatarKeys).toHaveBeenCalledExactlyOnceWith(expect.anything(), [`${ADA}/foto.jpg`]);
  });

  it("profili açık üye yoksa public_profiles okunmaz", async () => {
    query.order.mockResolvedValueOnce({
      data: [{ role_label: "Frontend", display_name: null, avatar_url: null }],
      error: null,
    });

    await expect(listPublicProductMembers(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: [{ name: null, project_role_label: "Frontend" }],
    });
    expect(from).toHaveBeenCalledExactlyOnceWith("public_product_members");
    expect(signAvatarKeys).toHaveBeenCalledExactlyOnceWith(expect.anything(), []);
  });

  it("başlık okunamazsa üye yine bağlantılı gelir, başlık boş kalır", async () => {
    query.order.mockResolvedValueOnce({
      data: [
        {
          role_label: "Tasarım",
          display_name: null,
          profile_user_id: ADA,
          name: "Ada",
          surname: "Yılmaz",
          avatar_url: null,
        },
      ],
      error: null,
    });
    (query.in as unknown as Mock).mockResolvedValueOnce({
      data: null,
      error: { message: "permission denied" },
    });

    await expect(listPublicProductMembers(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: [
        {
          user_id: ADA,
          profile_href: `/participants/${ADA}`,
          photo_url: null,
          headline: null,
          name: "Ada Yılmaz",
          project_role_label: "Tasarım",
        },
      ],
    });
    expect(console.error).toHaveBeenCalledWith(
      "[showcase] public_profiles headline:",
      "permission denied",
    );
  });

  it("okuma hatasında veritabanı ayrıntısı olmadan genel hata döndürür", async () => {
    query.order.mockResolvedValueOnce({ data: null, error: { message: "permission denied" } });

    await expect(listPublicProductMembers(PRODUCT_ID)).resolves.toEqual({
      ok: false,
      error: "Ürün ekibi şu an yüklenemiyor.",
    });
  });
});

describe("getPublicSprintName (AC-3.1.1-02)", () => {
  const SPRINTS = [
    { id: 3, name: "Sprint 2", starts_on: "2026-12-14", ends_on: "2026-12-20" },
    { id: 2, name: " Sprint 1 ", starts_on: "2026-12-07", ends_on: "2026-12-13" },
    { id: null, name: "Kimliksiz", starts_on: null, ends_on: null },
  ];

  it("kaynağı Sprint case olan üründe sprint adını görünümden okur", async () => {
    maybeSingle.mockResolvedValueOnce({
      data: { source: "sprint_case", sprint_id: 2 },
      error: null,
    });
    query.order.mockReturnValueOnce(query).mockResolvedValueOnce({ data: SPRINTS, error: null });

    await expect(getPublicSprintName(PRODUCT_ID)).resolves.toBe("Sprint 1");
    expect(from).toHaveBeenNthCalledWith(1, "public_products");
    expect(query.select).toHaveBeenNthCalledWith(1, "source, sprint_id");
    expect(query.eq).toHaveBeenCalledExactlyOnceWith("id", PRODUCT_ID);
    expect(from).toHaveBeenNthCalledWith(2, "public_showcase_sprints");
    expect(query.order).toHaveBeenNthCalledWith(1, "starts_on", { ascending: false });
    expect(query.order).toHaveBeenNthCalledWith(2, "id", { ascending: false });
  });

  it.each([
    ["kaynak Sprint case değil", { source: "independent", sprint_id: 2 }],
    ["sprint seçilmemiş", { source: "sprint_case", sprint_id: null }],
    ["ürün bulunamadı", null],
  ])("%s: sprint listesini okumadan null döner", async (_, data) => {
    maybeSingle.mockResolvedValueOnce({ data, error: null });

    await expect(getPublicSprintName(PRODUCT_ID)).resolves.toBeNull();
    expect(from).toHaveBeenCalledExactlyOnceWith("public_products");
  });

  it("sprint başlamış listede yoksa null döner", async () => {
    maybeSingle.mockResolvedValueOnce({
      data: { source: "sprint_case", sprint_id: 9 },
      error: null,
    });
    query.order.mockReturnValueOnce(query).mockResolvedValueOnce({ data: SPRINTS, error: null });

    await expect(getPublicSprintName(PRODUCT_ID)).resolves.toBeNull();
  });

  it("okuma hatasında satırı gizler ve hatayı loglar", async () => {
    maybeSingle.mockResolvedValueOnce({
      data: { source: "sprint_case", sprint_id: 2 },
      error: null,
    });
    query.order
      .mockReturnValueOnce(query)
      .mockResolvedValueOnce({ data: null, error: { message: "permission denied" } });

    await expect(getPublicSprintName(PRODUCT_ID)).resolves.toBeNull();
    expect(console.error).toHaveBeenCalledWith(
      "[showcase] getPublicSprintName sprints:",
      "permission denied",
    );

    maybeSingle.mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    await expect(getPublicSprintName(PRODUCT_ID)).resolves.toBeNull();
    expect(console.error).toHaveBeenCalledWith("[showcase] getPublicSprintName product:", "boom");
  });
});
