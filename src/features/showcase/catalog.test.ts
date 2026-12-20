import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("./queries", () => ({ listPublicCoverUrls: vi.fn() }));
vi.mock("@/shared/units/server", () => ({
  listUnitCategories: vi.fn(),
  unitCategoryCodes: vi.fn(),
}));
vi.mock("./likes", () => ({ listLikeCounts: vi.fn() }));

const { CHART_SIZE, categoryCovers, computeStats, isChartKey, narrowCatalog, rankChart } =
  await import("./catalog");
type CatalogProduct = import("./catalog").CatalogProduct;

function product(over: Partial<CatalogProduct> & { name: string }): CatalogProduct {
  return {
    id: over.name,
    slug: over.name.toLowerCase(),
    summary: "",
    category: "Sağlık",
    categoryCode: "saglik",
    maturity: "beta",
    publishedAt: "2026-06-01T00:00:00Z",
    updatedAt: "2026-06-01T00:00:00Z",
    teamSlug: "squad-1",
    collectionCount: 0,
    views30d: 0,
    likes: 0,
    editorsPickAt: null,
    ...over,
  };
}

describe("categoryCovers", () => {
  it("en çok beğenilen, beğeni yoksa en çok görüntülenen ürünün kapağını seçer; kapaksız ürün sayılmaz", () => {
    const covers = new Map<string, string | null>([
      ["A", "a.jpg"],
      ["B", "b.jpg"],
      ["C", null],
      ["D", "d.jpg"],
      ["E", "e.jpg"],
    ]);
    const result = categoryCovers(
      [
        product({ name: "A", likes: 1 }),
        product({ name: "B", likes: 3 }),
        product({ name: "C", likes: 9 }),
        product({ name: "D", categoryCode: "x", views30d: 2 }),
        product({ name: "E", categoryCode: "x", views30d: 5 }),
        product({ name: "F", categoryCode: "bos" }),
      ],
      covers,
    );
    expect(result.get("saglik")).toBe("b.jpg");
    expect(result.get("x")).toBe("e.jpg");
    expect(result.has("bos")).toBe(false);
  });
});

describe("rankChart", () => {
  const list = [
    product({
      name: "Ada",
      publishedAt: "2026-03-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
      collectionCount: 2,
    }),
    product({
      name: "Bal",
      publishedAt: "2026-05-01T00:00:00Z",
      updatedAt: "2026-05-02T00:00:00Z",
      collectionCount: 5,
      category: "Tarım",
      categoryCode: "tarim",
    }),
    product({
      name: "Can",
      publishedAt: "2026-05-01T00:00:00Z",
      updatedAt: "2026-07-01T00:00:00Z",
    }),
    product({ name: "Dal", publishedAt: null, updatedAt: null, collectionCount: 2 }),
  ];

  it("Yeni çıkanlar: yayın tarihine göre, eşitlikte ada göre; tarihsiz en sonda", () => {
    expect(rankChart(list, "yeni").map((p) => p.name)).toEqual(["Bal", "Can", "Ada", "Dal"]);
  });

  it("Koleksiyonların gözdesi: koleksiyon sayısına göre, koleksiyonda olmayan listelenmez", () => {
    expect(rankChart(list, "secilen").map((p) => p.name)).toEqual(["Bal", "Ada", "Dal"]);
  });

  it("En çok bakılanlar: 30 günlük görüntülenmeye göre, hiç bakılmayan listelenmez", () => {
    const viewed = [
      product({ name: "Ada", views30d: 3 }),
      product({ name: "Bal", views30d: 9 }),
      product({ name: "Can" }),
    ];
    expect(rankChart(viewed, "bakilan").map((p) => p.name)).toEqual(["Bal", "Ada"]);
  });

  it("En çok beğenilenler: beğeni sayısına göre, eşitlikte yeni yayımlanan önce; beğenisiz listelenmez (T-152)", () => {
    const liked = [
      product({ name: "Ada", likes: 4, publishedAt: "2026-03-01T00:00:00Z" }),
      product({ name: "Bal", likes: 7 }),
      product({ name: "Can", likes: 4, publishedAt: "2026-05-01T00:00:00Z" }),
      product({ name: "Dal" }),
    ];
    expect(rankChart(liked, "begenilen").map((p) => p.name)).toEqual(["Bal", "Can", "Ada"]);
  });

  it("Son güncellenenler: güncelleme tarihine göre", () => {
    expect(rankChart(list, "guncel").map((p) => p.name)).toEqual(["Ada", "Can", "Bal", "Dal"]);
  });

  it("kategori süzgeci (kod) yalnız o kategorideki ürünleri sıralar", () => {
    expect(rankChart(list, "yeni", "tarim").map((p) => p.name)).toEqual(["Bal"]);
    expect(rankChart(list, "yeni", "Tarım")).toEqual([]);
  });

  it("aynı adlı kategoriler (üç Diğer) koda göre ayrılır (T-145)", () => {
    const others = [
      product({ name: "Yaz", category: "Diğer", categoryCode: "other" }),
      product({ name: "Med", category: "Diğer", categoryCode: "new_media_other" }),
    ];
    expect(rankChart(others, "yeni", "new_media_other").map((p) => p.name)).toEqual(["Med"]);
  });

  it("en fazla CHART_SIZE ürün döner ve girdiyi değiştirmez", () => {
    const many = Array.from({ length: CHART_SIZE + 5 }, (_, i) => product({ name: `Ü${i}` }));
    const before = many.map((p) => p.name);
    expect(rankChart(many, "yeni")).toHaveLength(CHART_SIZE);
    expect(many.map((p) => p.name)).toEqual(before);
  });

  it("adresten gelen liste adı doğrulanır", () => {
    expect(
      ["yeni", "secilen", "guncel", "bakilan", "begenilen", "toString", "", undefined].map(
        isChartKey,
      ),
    ).toEqual([true, true, true, true, true, false, false, false]);
  });
});

describe("computeStats", () => {
  const now = new Date(2026, 11, 18);
  const catalog = {
    products: [
      product({ name: "A", publishedAt: new Date(2026, 11, 2).toISOString(), collectionCount: 1 }),
      product({
        name: "B",
        publishedAt: new Date(2026, 11, 10).toISOString(),
        teamSlug: "squad-2",
      }),
      product({
        name: "C",
        publishedAt: new Date(2026, 6, 1).toISOString(),
        maturity: "live",
        category: "Tarım",
      }),
      // 6 aydan eski: toplamda var, son aylarda yok.
      product({
        name: "D",
        publishedAt: new Date(2026, 4, 30).toISOString(),
        maturity: null,
        teamSlug: null,
      }),
      product({ name: "E", publishedAt: null }),
    ],
    categories: [
      { value: "saglik", label: "Sağlık", count: 4 },
      { value: "tarim", label: "Tarım", count: 1 },
      { value: "oyun", label: "Oyun", count: 0 },
    ],
  };
  const stats = computeStats(catalog, now);

  it("toplam, son 6 ay, ekip, kategori ve koleksiyon sayıları", () => {
    expect(stats).toMatchObject({
      total: 5,
      recent: 3,
      recentMonths: 6,
      teams: 2,
      activeCategories: 2,
      inCollections: 1,
    });
  });

  it("son 6 ayı eskiden yeniye sayar, boş ayı sıfırla gösterir", () => {
    expect(stats.months).toHaveLength(6);
    expect(stats.months.map((m) => m.count)).toEqual([1, 0, 0, 0, 0, 2]);
  });

  it("kategoriler ürün sayısına göre, ürünsüz kategori olmadan", () => {
    expect(stats.categories).toEqual([
      { label: "Sağlık", count: 4 },
      { label: "Tarım", count: 1 },
    ]);
  });

  it("olgunluk dağılımı her olgunluğu (sıfır olsa da) sayar", () => {
    const counts = Object.fromEntries(stats.maturity.map((m) => [m.label, m.count]));
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(4);
    expect(stats.maturity.length).toBeGreaterThanOrEqual(3);
  });
});

describe("narrowCatalog (T-145)", () => {
  const catalog = {
    products: [
      product({ name: "Web", categoryCode: "web" }),
      product({ name: "Film", categoryCode: "animation_2d" }),
    ],
    categories: [
      { value: "web", label: "Web", count: 1, unit: "yazilim" },
      { value: "animation_2d", label: "2D animasyon", count: 1, unit: "animasyon" },
    ],
  };

  it("birimin kategorilerindeki ürünleri ve kategorileri bırakır", () => {
    const narrowed = narrowCatalog(catalog, ["animation_2d", "animation_other"]);
    expect(narrowed.products.map((p) => p.name)).toEqual(["Film"]);
    expect(narrowed.categories.map((c) => c.value)).toEqual(["animation_2d"]);
    expect(rankChart(narrowed.products, "yeni").map((p) => p.name)).toEqual(["Film"]);
  });

  it("birim yokken katalog aynen döner", () => {
    expect(narrowCatalog(catalog, null)).toBe(catalog);
  });
});

describe("editorsPicks (T-137)", () => {
  it("yalnız işaretli ürünler, en yeni işaret önce; eşitlikte ada göre", async () => {
    const { editorsPicks } = await import("./catalog");
    const list = [
      product({ name: "Eski", editorsPickAt: "2026-12-01T00:00:00Z" }),
      product({ name: "İşaretsiz" }),
      product({ name: "Yeni", editorsPickAt: "2026-12-10T00:00:00Z" }),
      product({ name: "Aynı", editorsPickAt: "2026-12-01T00:00:00Z" }),
    ];
    expect(editorsPicks(list).map((p) => p.name)).toEqual(["Yeni", "Aynı", "Eski"]);
  });
});
