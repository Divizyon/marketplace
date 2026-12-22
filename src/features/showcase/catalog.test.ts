import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
  createPublicClient: vi.fn(),
}));
vi.mock("./queries", () => ({ listPublicCoverUrls: vi.fn() }));
vi.mock("@/shared/units/server", () => ({
  listUnitCategories: vi.fn(),
  unitCategoryCodes: vi.fn(),
}));
vi.mock("./likes", () => ({ listLikeCounts: vi.fn() }));

const { CHART_SIZE, computeStats, hasTrends, isChartKey, narrowCatalog, rankChanges, rankChart } =
  await import("./catalog");
type CatalogProduct = import("./catalog").CatalogProduct;

function product(over: Partial<CatalogProduct> & { name: string }): CatalogProduct {
  return {
    id: over.name,
    slug: over.name.toLowerCase(),
    summary: "",
    category: "Sağlık",
    categoryCode: "saglik",
    periodId: null,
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

describe("Yükselenler ve sıra değişimi (T-200)", () => {
  const p = (
    name: string,
    views30d: number,
    views30dWeekAgo: number,
    week = [0, 0],
    code = "web",
  ) =>
    product({
      name,
      views30d,
      categoryCode: code,
      trend: { views30dWeekAgo, views7d: week[0], viewsPrev7d: week[1] },
    });

  it("Yükselenler: artışa göre sıralar, artmayanı göstermez; eşit artışta son haftası çok olan önce", () => {
    const list = [
      p("Az", 0, 0, [5, 2]),
      p("Çok", 0, 0, [9, 1]),
      p("Eşit", 0, 0, [8, 5]),
      p("Düşen", 0, 0, [1, 4]),
    ];
    expect(rankChart(list, "yukselen").map((x) => x.name)).toEqual(["Çok", "Eşit", "Az"]);
  });

  it("önceki haftanın ziyareti yoksa ya da eğilim okunamadıysa karşılaştırma yoktur", () => {
    expect(hasTrends([p("Ada", 5, 0, [5, 0])])).toBe(false);
    expect(hasTrends([p("Ada", 5, 0, [5, 1])])).toBe(true);
    const unread = [product({ name: "Ada", views30d: 5 })];
    expect(hasTrends(unread)).toBe(false);
    expect(rankChart(unread, "yukselen")).toEqual([]);
    expect(rankChanges(unread).size).toBe(0);
  });

  it("sıra değişimi: yükselen +, düşen -, aynı 0, yeni giren new", () => {
    const list = [p("A", 9, 1), p("B", 8, 9), p("C", 7, 0), p("D", 6, 0.5)];
    expect(Object.fromEntries(rankChanges(list))).toEqual({ A: 1, B: -1, C: "new", D: -1 });
  });

  it("sıra değişimi yalnız süzülen kategori içinde hesaplanır", () => {
    const list = [p("A", 9, 9, [0, 0], "oyun"), p("B", 8, 1), p("C", 7, 2)];
    expect(Object.fromEntries(rankChanges(list, "web"))).toEqual({ B: 1, C: -1 });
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

  it("En çok ziyaret edilenler: 30 günlük görüntülenmeye göre, hiç bakılmayan listelenmez", () => {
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
  const catalog = {
    products: [
      product({ name: "A", periodId: "p-guz", collectionCount: 1 }),
      product({ name: "B", periodId: "p-guz", teamSlug: "squad-2" }),
      product({ name: "C", periodId: "p-bahar", maturity: "live", category: "Tarım" }),
      product({ name: "D", periodId: null, maturity: null, teamSlug: null }),
      // Listede olmayan (silinmiş) dönem: dönemsiz sayılır, toplam tutar.
      product({ name: "E", periodId: "p-silinmis" }),
    ],
    categories: [
      { value: "saglik", label: "Sağlık", count: 4 },
      { value: "tarim", label: "Tarım", count: 1 },
      { value: "oyun", label: "Oyun", count: 0 },
    ],
    periods: [
      { id: "p-guz", name: "2025 Güz" },
      { id: "p-bahar", name: "2025 Bahar" },
      { id: "p-bos", name: "Boş Dönem" },
    ],
  };
  const stats = computeStats(catalog);

  it("toplam, ekip, kategori ve koleksiyon sayıları", () => {
    expect(stats).toMatchObject({ total: 5, teams: 2, activeCategories: 2, inCollections: 1 });
  });

  it("D1: dönemlere göre sayar, boş dönemi göstermez, dönemsizi en sonda gri satırda toplar", () => {
    expect(stats.periods).toEqual([
      // Dönem sütunu bağlantı değildir (21 Ara kararı).
      { label: "2025 Güz", count: 2 },
      { label: "2025 Bahar", count: 1 },
      { label: "Dönemsiz", count: 2, muted: true },
    ]);
    expect(stats.periods.reduce((sum, row) => sum + row.count, 0)).toBe(stats.total);
  });

  it("kategoriler ürün sayısına göre, ürünsüz kategori olmadan", () => {
    expect(stats.categories.map(({ label, count }) => ({ label, count }))).toEqual([
      { label: "Sağlık", count: 4 },
      { label: "Tarım", count: 1 },
    ]);
  });

  it("K2: kategori ve olgunluk satırları vitrinin mevcut süzgeç adreslerine bağlanır", () => {
    expect(stats.categories[0].href).toBe("/?birim=tumu&category=saglik#urunler");
    expect(stats.maturity.find((m) => m.label === "Demo")?.href).toBe(
      "/?birim=tumu&maturity=demo#urunler",
    );
  });

  it("D2: olgunluk her olgunluğu (sıfır olsa da) sayar, boşları gri Belirtilmemiş satırında toplar, toplam tutar", () => {
    expect(stats.maturity.map((m) => [m.label, m.count])).toEqual([
      ["Demo", 0],
      ["Beta", 3],
      ["Yayında", 1],
      ["Durduruldu", 0],
      ["Belirtilmemiş", 1],
    ]);
    const unspecified = stats.maturity.at(-1);
    expect(unspecified).toMatchObject({ muted: true });
    expect(unspecified?.href).toBeUndefined();
    expect(stats.maturity.reduce((sum, m) => sum + m.count, 0)).toBe(stats.total);
  });
});

describe("computeStats kategoriler (D3)", () => {
  const cat = (value: string, label: string, count: number) => ({ value, label, count });
  const make = (categories: ReturnType<typeof cat>[]) => ({
    products: categories.flatMap((c) =>
      Array.from({ length: c.count }, (_, i) =>
        product({ name: `${c.value}-${i}`, categoryCode: c.value, category: c.label }),
      ),
    ),
    categories,
    periods: [],
  });
  const total = (rows: { count: number }[]) => rows.reduce((sum, r) => sum + r.count, 0);

  it("sözlükte olmayan kategorideki ürünler gri Belirtilmemiş satırında sayılır; toplam tutar", () => {
    const data = make([cat("web", "Web", 3)]);
    data.products.push(product({ name: "yetim", categoryCode: "silinmis", category: "Silinmiş" }));
    const stats = computeStats(data);
    expect(stats.categories.at(-1)).toEqual({ label: "Belirtilmemiş", count: 1, muted: true });
    expect(total(stats.categories)).toBe(stats.total);
  });

  it("D3: üç birimin Diğer kategorisi tek gri satırda, her zaman en altta, hepsinin koduyla süzer", () => {
    const stats = computeStats(
      make([
        cat("other", "Diğer", 9),
        cat("web", "Web", 5),
        cat("new_media_other", "Diğer", 4),
        cat("ai", "Yapay zekâ", 3),
        cat("animation_other", "Diğer", 0),
      ]),
    );
    expect(stats.categories.map((r) => r.label)).toEqual(["Web", "Yapay zekâ", "Diğer"]);
    expect(stats.categories.at(-1)).toEqual({
      label: "Diğer",
      count: 13,
      muted: true,
      href: "/?birim=tumu&category=other&category=new_media_other#urunler",
    });
    expect(stats.categories.slice(0, -1).every((r) => !r.muted)).toBe(true);
    expect(total(stats.categories)).toBe(stats.total);
  });

  it("1 ürünlü kategoriler de ayrı satırdır; eşitlikte ada göre, Diğer yine en altta", () => {
    const stats = computeStats(
      make([
        cat("video", "Video", 1),
        cat("web", "Web", 5),
        cat("tool_library", "Araç/Kütüphane", 1),
        cat("audio", "Ses ve podcast", 1),
        cat("other", "Diğer", 9),
      ]),
    );
    expect(stats.categories.map((r) => r.label)).toEqual([
      "Web",
      "Araç/Kütüphane",
      "Ses ve podcast",
      "Video",
      "Diğer",
    ]);
    expect(total(stats.categories)).toBe(stats.total);
  });
});

describe("computeStats birimler (K1)", () => {
  const cat = (value: string, label: string, count: number, unit: string) => ({
    value,
    label,
    count,
    unit,
  });
  const categories = [
    cat("web", "Web", 3, "yazilim"),
    cat("game", "Oyun", 2, "yazilim"),
    cat("video", "Video", 1, "yeni_medya"),
    cat("animation_2d", "2D animasyon", 4, "animasyon"),
    cat("stop_motion", "Stop motion", 0, "animasyon"),
  ];
  const catalog = {
    products: categories.flatMap((c) =>
      Array.from({ length: c.count }, (_, i) =>
        product({ name: `${c.value}-${i}`, categoryCode: c.value, category: c.label }),
      ),
    ),
    categories,
    periods: [],
  };

  it("her birimin ürün sayısını, birimin vitrin adresiyle birlikte verir; toplam tutar", () => {
    const { units, total } = computeStats(catalog);
    expect(units).toEqual([
      { label: "Yazılım", count: 5, href: "/?birim=yazilim#urunler" },
      { label: "Yeni Medya", count: 1, href: "/?birim=yeni_medya#urunler" },
      { label: "Animasyon", count: 4, href: "/?birim=animasyon#urunler" },
    ]);
    expect(units.reduce((sum, u) => sum + u.count, 0)).toBe(total);
  });

  it("birimi boş kategorideki ürünler gri Belirtilmemiş satırında sayılır; toplam tutar", () => {
    const cats = [...categories, { value: "misc", label: "Misc", count: 2, unit: null }];
    const withUnitless = {
      ...catalog,
      products: [
        ...catalog.products,
        ...[0, 1].map((i) =>
          product({ name: `misc-${i}`, categoryCode: "misc", category: "Misc" }),
        ),
      ],
      categories: cats as typeof categories,
    };
    const { units, total } = computeStats(withUnitless);
    expect(units.at(-1)).toEqual({ label: "Belirtilmemiş", count: 2, muted: true });
    expect(units.reduce((sum, u) => sum + u.count, 0)).toBe(total);
  });

  it("boş veride her birim sıfırdır", () => {
    const { units } = computeStats({ products: [], categories: [], periods: [] });
    expect(units.map((u) => u.count)).toEqual([0, 0, 0]);
  });
});

describe("computeStats öne çıkanlar (K5)", () => {
  const catalog = {
    products: [
      product({ name: "A", views30d: 10 }),
      product({ name: "B", views30d: 50 }),
      product({ name: "C", views30d: 0 }),
      product({ name: "D", views30d: 10 }),
      product({ name: "E", views30d: 3 }),
      product({ name: "F", views30d: 2 }),
      product({ name: "G", views30d: 1 }),
    ],
    categories: [],
    periods: [],
  };

  it("son 30 günde en çok bakılan ilk 5 ürün; eşitlikte ada göre, görüntülenmesi 0 olan yok", () => {
    expect(computeStats(catalog).topViewed).toEqual([
      { label: "B", count: 50, href: "/showcase/b" },
      { label: "A", count: 10, href: "/showcase/a" },
      { label: "D", count: 10, href: "/showcase/d" },
      { label: "E", count: 3, href: "/showcase/e" },
      { label: "F", count: 2, href: "/showcase/f" },
    ]);
  });

  it("hiç görüntülenme yoksa boş liste", () => {
    const empty = { ...catalog, products: [product({ name: "A" })] };
    expect(computeStats(empty).topViewed).toEqual([]);
  });

  it("T-163: kaydedilme ve koleksiyona eklenme kimliğe göre eşlenir; vitrinde olmayan ürün düşer", () => {
    const stats = computeStats(catalog, {
      people: { participants: 4, mentors: 1 },
      saves: new Map([
        ["C", 2],
        ["A", 6],
        ["vitrinde-yok", 99],
      ]),
      collectionAdds: new Map([["G", 3]]),
    });
    expect(stats.people).toEqual({ participants: 4, mentors: 1 });
    expect(stats.topSaved).toEqual([
      { label: "A", count: 6, href: "/showcase/a" },
      { label: "C", count: 2, href: "/showcase/c" },
    ]);
    expect(stats.topCollected).toEqual([{ label: "G", count: 3, href: "/showcase/g" }]);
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
    periods: [],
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
