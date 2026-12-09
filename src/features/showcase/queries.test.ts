import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getProductLabels,
  getPublicCoverImage,
  getPublicProductBySlug,
  listPublicGallery,
  listPublicProductLinks,
  listPublicProductMembers,
  listPublishedProducts,
  listShowcaseFilterOptions,
} from "./queries";
import type { ShowcaseQuery } from "./types";

vi.mock("server-only", () => ({}));

const signStorageKeys = vi.fn();
vi.mock("@/shared/product-images/signed-urls", () => ({
  signStorageKeys: (...args: unknown[]) => signStorageKeys(...args),
}));

// Zincirlenebilir sorgu taklidi: her adım kendini döner; liste `limit`, detay `maybeSingle` ile çözülür.
const limit = vi.fn();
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
    expect(query.order).toHaveBeenNthCalledWith(1, "published_at", { ascending: false });
    expect(query.order).toHaveBeenNthCalledWith(2, "id");
    expect(query.in).not.toHaveBeenCalled();
  });

  it("seçilen filtrelerin hepsini uygular, boş filtreyi sorguya eklemez (AC-3.4.1-01)", async () => {
    limit.mockResolvedValue({ data: [], error: null });
    const filters: ShowcaseQuery = {
      category: ["web", "mobile"],
      maturity: ["beta"],
      platform: [],
      source: ["hackathon"],
      sort: "newest",
    };
    await listPublishedProducts(filters);

    expect(query.eq).toHaveBeenCalledExactlyOnceWith("status", "published");
    expect(query.in).toHaveBeenCalledTimes(3);
    expect(query.in).toHaveBeenCalledWith("category", ["web", "mobile"]);
    expect(query.in).toHaveBeenCalledWith("maturity", ["beta"]);
    expect(query.in).toHaveBeenCalledWith("source", ["hackathon"]);
  });

  it.each([
    ["updated", "updated_at", false],
    ["name", "name_sort_tr", true],
  ] as const)(
    "%s sıralamasında %s kolonuna, sonra id'ye göre sıralar",
    async (sort, column, ascending) => {
      limit.mockResolvedValue({ data: [], error: null });
      await listPublishedProducts({ category: [], maturity: [], platform: [], source: [], sort });

      expect(query.order).toHaveBeenNthCalledWith(1, column, { ascending });
      expect(query.order).toHaveBeenNthCalledWith(2, "id");
    },
  );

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
      "id, slug, name, summary, description, category, platform, partner_id, maturity, status, updated_at, video_url, support_email",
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
    signStorageKeys.mockResolvedValueOnce(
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
    expect(signStorageKeys).toHaveBeenCalledWith(expect.anything(), ["p/1.jpg", "p/3.jpg"]);
  });

  it("okuma hatasında imza üretmez, kullanıcıya genel hata döner", async () => {
    query.order.mockResolvedValueOnce({ data: null, error: { message: "veritabanı ayrıntısı" } });

    await expect(listPublicGallery(PRODUCT_ID)).resolves.toEqual({
      ok: false,
      error: "Görseller şu an yüklenemiyor.",
    });
    expect(signStorageKeys).not.toHaveBeenCalled();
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
    signStorageKeys.mockResolvedValueOnce(new Map([["p/kapak.webp", "https://imza.test/k"]]));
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
    signStorageKeys.mockResolvedValueOnce(new Map([["p/k.jpg", null]]));
    await expect(getPublicCoverImage(PRODUCT_ID)).resolves.toEqual({ ok: true, data: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("görsel olmayan ya da başarısız yanıtta hata döner", async () => {
    coverRow("p/k.jpg");
    signStorageKeys.mockResolvedValueOnce(new Map([["p/k.jpg", "https://imza.test/k"]]));
    fetchMock.mockResolvedValueOnce(
      new Response("<html>", { headers: { "content-type": "text/html" } }),
    );
    await expect(getPublicCoverImage(PRODUCT_ID)).resolves.toMatchObject({ ok: false });

    coverRow("p/k.jpg");
    signStorageKeys.mockResolvedValueOnce(new Map([["p/k.jpg", "https://imza.test/k"]]));
    fetchMock.mockRejectedValueOnce(new Error("zaman aşımı"));
    await expect(getPublicCoverImage(PRODUCT_ID)).resolves.toMatchObject({ ok: false });
  });

  it("okuma hatasında imza üretmez", async () => {
    limit.mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    await expect(getPublicCoverImage(PRODUCT_ID)).resolves.toEqual({
      ok: false,
      error: "Kapak görseli şu an yüklenemiyor.",
    });
    expect(signStorageKeys).not.toHaveBeenCalled();
  });
});

describe("getProductLabels", () => {
  it("platform etiketini ve partner adını sözlüklerden okur", async () => {
    maybeSingle
      .mockResolvedValueOnce({ data: { label: "Web" }, error: null })
      .mockResolvedValueOnce({ data: { name: "Örnek Partner" }, error: null });

    await expect(getProductLabels("web", "partner-1")).resolves.toEqual({
      platform: "Web",
      partner: "Örnek Partner",
    });
    expect(from).toHaveBeenCalledWith("platforms");
    expect(from).toHaveBeenCalledWith("partners");
    expect(query.eq).toHaveBeenCalledWith("code", "web");
    expect(query.eq).toHaveBeenCalledWith("id", "partner-1");
  });

  it("değer yoksa sözlüğe gitmez", async () => {
    await expect(getProductLabels(null, null)).resolves.toEqual({ platform: null, partner: null });
    expect(from).not.toHaveBeenCalled();
  });

  it("sözlük okunamazsa satırı boş bırakır, hata fırlatmaz", async () => {
    maybeSingle.mockResolvedValueOnce({ data: null, error: { message: "boom" } });

    await expect(getProductLabels("web", null)).resolves.toEqual({
      platform: null,
      partner: null,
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

describe("listPublicProductMembers (AC-3.2.1-03)", () => {
  it("yalnızca public_product_members görünümünden rol etiketini okur, isim göstermez", async () => {
    query.order.mockResolvedValueOnce({
      data: [{ role_label: "Frontend" }, { role_label: " Backend " }, { role_label: null }],
      error: null,
    });

    await expect(listPublicProductMembers(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: [
        { name: null, project_role_label: "Frontend" },
        { name: null, project_role_label: "Backend" },
        { name: null, project_role_label: null },
      ],
    });
    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(from).toHaveBeenCalledExactlyOnceWith("public_product_members");
    expect(query.select).toHaveBeenCalledExactlyOnceWith("role_label");
    expect(query.eq).toHaveBeenCalledExactlyOnceWith("product_id", PRODUCT_ID);
  });

  it("okuma hatasında veritabanı ayrıntısı olmadan genel hata döndürür", async () => {
    query.order.mockResolvedValueOnce({ data: null, error: { message: "permission denied" } });

    await expect(listPublicProductMembers(PRODUCT_ID)).resolves.toEqual({
      ok: false,
      error: "Ürün ekibi şu an yüklenemiyor.",
    });
  });
});
