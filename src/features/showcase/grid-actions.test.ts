import { beforeEach, describe, expect, it, vi } from "vitest";
import { fail, ok, type Result } from "@/shared/result";
import { load_showcase_grid, load_showcase_period_section } from "./grid-actions";
import {
  fetchPeriodRows,
  fetchPublishedRows,
  listPublicCoverUrls,
  listPublishedCoverKeys,
  loadShowcaseDictionaries,
  searchPublicProfiles,
  signPublicCoverUrls,
  type CoverKeys,
  type PublishedRow,
  type ShowcaseDictionaries,
} from "./queries";
import type { FilterOptions } from "./types";
import { listUnitCategories, readUnit, unitCategoryCodes } from "@/shared/units/server";
import { listProductViews } from "./views";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
  createPublicClient: vi.fn(),
}));
vi.mock("@/shared/units/server", () => ({
  readUnit: vi.fn(),
  unitCategoryCodes: vi.fn(),
  listUnitCategories: vi.fn(),
}));
vi.mock("./queries", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./queries")>()),
  fetchPeriodRows: vi.fn(),
  fetchPublishedRows: vi.fn(),
  listPublicCoverUrls: vi.fn(),
  listPublishedCoverKeys: vi.fn(),
  loadShowcaseDictionaries: vi.fn(),
  searchPublicProfiles: vi.fn(),
  signPublicCoverUrls: vi.fn(),
  withLogoIcons: vi.fn(async (covers: ReadonlyMap<string, string | null>) => new Map(covers)),
}));
vi.mock("./views", () => ({
  listProductViews: vi.fn(async (ids: readonly string[]) => new Map(ids.map((id) => [id, 7]))),
}));

const rows = vi.mocked(fetchPublishedRows);
const periodRows = vi.mocked(fetchPeriodRows);
const coverKeys = vi.mocked(listPublishedCoverKeys);
const sign = vi.mocked(signPublicCoverUrls);
const pageCovers = vi.mocked(listPublicCoverUrls);
const dictionaries = vi.mocked(loadShowcaseDictionaries);
const searchPeople = vi.mocked(searchPublicProfiles);
const PERIOD = { name: "2026 Güz" };
const KEYS: CoverKeys = new Map([["p1", "p1/kapak.webp"]]);

const OPTIONS: FilterOptions = {
  category: [
    { value: "web", label: "Web" },
    { value: "mobile", label: "Mobil" },
  ],
  maturity: [],
  platform: [{ value: "ios", label: "iOS" }],
  source: [],
  technology: [],
  sprint: [],
  period: [],
};

const DICTIONARIES: ShowcaseDictionaries = {
  options: OPTIONS,
  // Sayfada olmayan ürünün dönemi yanıta girmez.
  productPeriods: new Map([
    ["p1", PERIOD],
    ["baska", PERIOD],
  ]),
};

const ROW: PublishedRow = {
  id: "p1",
  slug: "urun-1",
  name: "Ürün",
  summary: "Özet",
  category: "web",
  platform: "ios",
  platforms: ["ios"],
  maturity: "beta",
  published_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

beforeEach(() => {
  vi.resetAllMocks();
  rows.mockResolvedValue(ok([ROW]));
  coverKeys.mockResolvedValue(ok(KEYS));
  sign.mockResolvedValue(new Map([["p1", "https://imzali/kapak"]]));
  pageCovers.mockResolvedValue(ok(new Map([["p1", "https://imzali/yedek"]])));
  dictionaries.mockResolvedValue(ok(DICTIONARIES));
  searchPeople.mockResolvedValue(ok([]));
  vi.mocked(readUnit).mockResolvedValue(null);
  vi.mocked(unitCategoryCodes).mockResolvedValue(null);
  vi.mocked(listUnitCategories).mockResolvedValue(
    ok([
      { code: "web", label: "Web", unit: "yazilim", isActive: true },
      { code: "mobile", label: "Mobil", unit: "yazilim", isActive: true },
      { code: "video", label: "Video", unit: "yeni_medya", isActive: true },
      { code: "blockchain", label: "Blockchain", unit: "yazilim", isActive: false },
    ]),
  );
});

describe("load_showcase_grid · hız (AC-3.4.2-02, TS-F3.4-012)", () => {
  it("liste, kapak anahtarları ve imza sözlükleri beklemeden çalışır", async () => {
    const pending = deferred<Result<ShowcaseDictionaries>>();
    dictionaries.mockReturnValue(pending.promise);

    const result = load_showcase_grid("q=QA&category=web");
    await vi.waitFor(() => expect(sign).toHaveBeenCalledWith(["p1"], KEYS));
    expect(rows).toHaveBeenCalledWith(expect.objectContaining({ q: "QA", category: ["web"] }));
    expect(coverKeys).toHaveBeenCalledTimes(1);

    pending.resolve(ok(DICTIONARIES));
    const loaded = await result;
    expect(rows).toHaveBeenCalledTimes(1);
    expect(pageCovers).not.toHaveBeenCalled();
    expect(loaded).toEqual(
      ok({
        options: OPTIONS,
        category_labels: new Map([
          ["web", "Web"],
          ["mobile", "Mobil"],
        ]),
        query: expect.objectContaining({ q: "QA", category: ["web"] }),
        result: ok({
          products: [
            {
              id: "p1",
              slug: "urun-1",
              name: "Ürün",
              summary: "Özet",
              category: "web",
              maturity: "beta",
              platforms: [{ code: "ios", label: "iOS" }],
            },
          ],
          hasNextPage: false,
        }),
        sections: null,
        covers: new Map([["p1", "https://imzali/kapak"]]),
        icons: new Map([["p1", "https://imzali/kapak"]]),
        periods: new Map([["p1", PERIOD]]),
        views: new Map([["p1", 7]]),
        people: [],
      }),
    );
  });

  it("arama metni varken 1. sayfada kişileri paralel arar; aramasızken kişi sorgusu atmaz", async () => {
    const person = {
      user_id: "u1",
      name: "Ayşe Yılmaz",
      headline: "Tasarımcı",
      photo_url: null,
      profile_href: "/participants/u1",
    };
    searchPeople.mockResolvedValueOnce(ok([person]));

    const searched = await load_showcase_grid("q=Ayşe");
    expect(searchPeople).toHaveBeenCalledWith("Ayşe");
    expect(searched.ok && searched.data.people).toEqual([person]);

    searchPeople.mockClear();
    const empty = await load_showcase_grid("");
    expect(searchPeople).not.toHaveBeenCalled();
    expect(empty.ok && empty.data.people).toEqual([]);
  });

  it("görüntülenme okunamazsa liste yine döner, göz ikonu için sayı yok (T-140)", async () => {
    vi.mocked(listProductViews).mockResolvedValueOnce(null);
    const loaded = await load_showcase_grid("q=QA");
    expect(loaded.ok && loaded.data.result.ok).toBe(true);
    expect(loaded.ok && loaded.data.views).toBeNull();
  });

  it("kapak anahtarları liste sorgusunu beklemeden istenir", async () => {
    const pending = deferred<Result<PublishedRow[]>>();
    rows.mockReturnValue(pending.promise);

    const result = load_showcase_grid("q=QA");
    expect(coverKeys).toHaveBeenCalledTimes(1);

    pending.resolve(ok([ROW]));
    await result;
  });

  it("bilinmeyen değer atılınca liste doğrulanmış seçimle yeniden sorgulanır", async () => {
    const loaded = await load_showcase_grid("q=QA&category=web&category=yok");

    expect(rows).toHaveBeenCalledTimes(2);
    expect(rows).toHaveBeenLastCalledWith(expect.objectContaining({ category: ["web"] }));
    expect(loaded.ok && loaded.data.query.category).toEqual(["web"]);
    // Yeniden sorguda kapak anahtarları tekrar okunmaz.
    expect(coverKeys).toHaveBeenCalledTimes(1);
  });

  it("çok sayıda değer içeren adreste sözlük beklenir, liste bir kez sorgulanır", async () => {
    const many = Array.from({ length: 51 }, (_, i) => `category=c${i}`).join("&");
    const loaded = await load_showcase_grid(`${many}&category=web`);

    expect(rows).toHaveBeenCalledTimes(1);
    expect(rows).toHaveBeenCalledWith(expect.objectContaining({ category: ["web"] }));
    expect(loaded.ok).toBe(true);
  });

  it("sözlük okunamazsa hata döner", async () => {
    dictionaries.mockResolvedValue(fail("Filtreler şu an yüklenemiyor."));

    await expect(load_showcase_grid("")).resolves.toEqual(fail("Filtreler şu an yüklenemiyor."));
  });

  it("liste okunamazsa hata sonucu döner, kapak imzalanmaz, dönem boş", async () => {
    rows.mockResolvedValue(fail("Ürünler şu an yüklenemiyor."));

    const loaded = await load_showcase_grid("q=QA");
    expect(loaded.ok && loaded.data.result).toEqual(fail("Ürünler şu an yüklenemiyor."));
    expect(loaded.ok && loaded.data.covers).toEqual(new Map());
    expect(sign).not.toHaveBeenCalled();
    expect(pageCovers).not.toHaveBeenCalled();
    expect(loaded.ok && loaded.data.periods).toEqual(new Map());
  });

  it("kapak ön okuması başarısızsa sayfadaki kapaklar ayrıca okunur", async () => {
    coverKeys.mockResolvedValue(fail("Kapak ön okuması eksik kaldı."));

    const loaded = await load_showcase_grid("q=QA");
    expect(sign).not.toHaveBeenCalled();
    expect(pageCovers).toHaveBeenCalledWith(["p1"]);
    expect(loaded.ok && loaded.data.covers).toEqual(new Map([["p1", "https://imzali/yedek"]]));
  });

  it("kapaklar hiç okunamazsa liste yine döner, kapaklar boş", async () => {
    coverKeys.mockResolvedValue(fail("Kapak görselleri şu an yüklenemiyor."));
    pageCovers.mockResolvedValue(fail("Kapak görselleri şu an yüklenemiyor."));

    const loaded = await load_showcase_grid("q=QA");
    expect(loaded.ok && loaded.data.result.ok).toBe(true);
    expect(loaded.ok && loaded.data.covers).toEqual(new Map());
  });

  it("dönemler sözlük okumasından, yalnız sayfadaki ürünler için gelir (AC-6.3.3-01)", async () => {
    const loaded = await load_showcase_grid("q=QA");
    expect(loaded.ok && loaded.data.periods).toEqual(new Map([["p1", PERIOD]]));
  });

  it("dönemi olmayan ürün dönemsiz çizilir", async () => {
    dictionaries.mockResolvedValue(ok({ options: OPTIONS, productPeriods: new Map() }));

    const loaded = await load_showcase_grid("q=QA");
    expect(loaded.ok && loaded.data.result.ok).toBe(true);
    expect(loaded.ok && loaded.data.periods).toEqual(new Map());
  });
});

describe("load_showcase_grid · birim (T-145)", () => {
  it("birim seçiliyken liste ve arama birimin kategorileriyle süzülür; seçim aynen kalır", async () => {
    vi.mocked(readUnit).mockResolvedValue("yazilim");
    vi.mocked(unitCategoryCodes).mockResolvedValue(["web", "mobile", "blockchain"]);
    const loaded = await load_showcase_grid("q=oyun&birim=yazilim");

    expect(readUnit).toHaveBeenCalledWith("yazilim");
    expect(rows).toHaveBeenCalledWith(
      expect.objectContaining({ q: "oyun", category: ["web", "mobile", "blockchain"] }),
    );
    expect(loaded.ok && loaded.data.query.category).toEqual([]);
  });

  it("seçili kategori birimle kesiştirilir", async () => {
    vi.mocked(unitCategoryCodes).mockResolvedValue(["web"]);
    await load_showcase_grid("q=QA&category=web&category=mobile");
    expect(rows).toHaveBeenLastCalledWith(expect.objectContaining({ category: ["web"] }));
  });

  it("birim dışındaki kategori seçimi atılır; boş kesişimle tüm ürünler istenmez", async () => {
    vi.mocked(unitCategoryCodes).mockResolvedValue(["video"]);
    const loaded = await load_showcase_grid("q=QA&category=web");
    // Erken (doğrulanmamış) okuma boş kesişimde sorgu atmaz; doğrulanmış seçimle birim istenir.
    expect(rows).toHaveBeenCalledTimes(1);
    expect(rows).toHaveBeenCalledWith(expect.objectContaining({ category: ["video"] }));
    expect(loaded.ok && loaded.data.query.category).toEqual([]);
  });

  it("kategori seçenekleri yalnız aktif ve birimdeki kategorilerdir", async () => {
    vi.mocked(unitCategoryCodes).mockResolvedValue(["video"]);
    dictionaries.mockResolvedValue(
      ok({
        ...DICTIONARIES,
        options: {
          ...OPTIONS,
          category: [...OPTIONS.category, { value: "video", label: "Video" }],
        },
      }),
    );
    const loaded = await load_showcase_grid("");
    expect(loaded.ok && loaded.data.options.category.map((c) => c.value)).toEqual(["video"]);

    vi.mocked(unitCategoryCodes).mockResolvedValue(null);
    dictionaries.mockResolvedValue(
      ok({
        ...DICTIONARIES,
        options: { ...OPTIONS, category: [{ value: "blockchain", label: "Blockchain" }] },
      }),
    );
    const all = await load_showcase_grid("");
    expect(all.ok && all.data.options.category).toEqual([]);
    expect(all.ok && all.data.category_labels.get("blockchain")).toBe("Blockchain");
  });
});

describe("load_showcase_grid · dönem bölümleri (21 Ara kararı)", () => {
  const D1 = "00000000-0000-4000-8000-0000000000d1";
  const D2 = "00000000-0000-4000-8000-0000000000d2";
  const WITH_PERIODS: ShowcaseDictionaries = {
    ...DICTIONARIES,
    options: {
      ...OPTIONS,
      period: [
        { value: D1, label: "2026 Güz", count: 3 },
        { value: D2, label: "2025 Bahar", count: 1 },
      ],
    },
  };
  const CARD = {
    id: "p1",
    slug: "urun-1",
    name: "Ürün",
    summary: "Özet",
    category: "web",
    maturity: "beta",
    platforms: [{ code: "ios", label: "iOS" }],
  };

  beforeEach(() => {
    dictionaries.mockResolvedValue(ok(WITH_PERIODS));
    periodRows.mockResolvedValue(ok([ROW]));
  });

  it("aramasız ana listede en yeni dönem yüklenir; sayfalı liste sorgulanmaz", async () => {
    const loaded = await load_showcase_grid("");

    expect(rows).not.toHaveBeenCalled();
    expect(periodRows).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ q: "" }), D1);
    expect(loaded.ok && loaded.data.sections).toEqual({
      items: [{ period_id: D1, name: "2026 Güz", products: [CARD] }],
      next_index: 1,
    });
    expect(loaded.ok && loaded.data.result).toEqual(ok({ products: [CARD], hasNextPage: false }));
    expect(loaded.ok && loaded.data.covers).toEqual(new Map([["p1", "https://imzali/kapak"]]));
    expect(loaded.ok && loaded.data.views).toEqual(new Map([["p1", 7]]));
  });

  it("filtreyle eşleşen ürünü olmayan dönem atlanır, bölüm olmaz", async () => {
    periodRows.mockResolvedValueOnce(ok([])).mockResolvedValueOnce(ok([ROW]));

    const loaded = await load_showcase_grid("category=web&category=mobile");

    expect(periodRows).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ category: ["web", "mobile"] }),
      D1,
    );
    expect(periodRows).toHaveBeenNthCalledWith(2, expect.anything(), D2);
    expect(loaded.ok && loaded.data.sections).toEqual({
      items: [{ period_id: D2, name: "2025 Bahar", products: [CARD] }],
      next_index: null,
    });
  });

  it("hiçbir dönemde ürün yoksa bölüm yok, sonuç boş", async () => {
    periodRows.mockResolvedValue(ok([]));

    const loaded = await load_showcase_grid("");

    expect(loaded.ok && loaded.data.sections).toEqual({ items: [], next_index: null });
    expect(loaded.ok && loaded.data.result).toEqual(ok({ products: [], hasNextPage: false }));
  });

  it("dönem okunamazsa hata sonucu döner", async () => {
    periodRows.mockResolvedValue(fail("Ürünler şu an yüklenemiyor."));

    const loaded = await load_showcase_grid("");

    expect(loaded.ok && loaded.data.result).toEqual(fail("Ürünler şu an yüklenemiyor."));
    expect(loaded.ok && loaded.data.sections).toBeNull();
  });

  it("adresteki eski dönem ve sayfa parametresi yok sayılır, sayfa normal açılır", async () => {
    const loaded = await load_showcase_grid(`period=${D2}&page=3`);

    expect(loaded.ok && loaded.data.query.period).toEqual([]);
    expect(loaded.ok && loaded.data.query.page).toBe(1);
    expect(periodRows).toHaveBeenCalledWith(expect.anything(), D1);
  });

  it("arama ve kategori sayfası sayfalı kalır; adresteki dönem orada da okunmaz", async () => {
    await load_showcase_grid(`q=QA&period=${D1}`);
    await load_showcase_grid("category=web");

    expect(periodRows).not.toHaveBeenCalled();
    for (const [query] of rows.mock.calls) expect(query.period).toEqual([]);
  });
});

describe("load_showcase_period_section", () => {
  const D1 = "00000000-0000-4000-8000-0000000000d1";
  const D2 = "00000000-0000-4000-8000-0000000000d2";

  beforeEach(() => {
    dictionaries.mockResolvedValue(
      ok({
        ...DICTIONARIES,
        options: {
          ...OPTIONS,
          period: [
            { value: D1, label: "2026 Güz", count: 3 },
            { value: D2, label: "2025 Bahar", count: 1 },
          ],
        },
      }),
    );
    periodRows.mockResolvedValue(ok([ROW]));
  });

  it("verilen yerden sıradaki dönemi seçimle birlikte döndürür", async () => {
    const loaded = await load_showcase_period_section("?category=web&category=mobile", 1);

    expect(periodRows).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ category: ["web", "mobile"] }),
      D2,
    );
    expect(pageCovers).toHaveBeenCalledWith(["p1"]);
    expect(loaded.ok && loaded.data.section?.period_id).toBe(D2);
    expect(loaded.ok && loaded.data.next_index).toBeNull();
    expect(loaded.ok && loaded.data.covers).toEqual(new Map([["p1", "https://imzali/yedek"]]));
  });

  it("kalan dönemler boşsa bölüm ve sıradaki yer yok", async () => {
    periodRows.mockResolvedValue(ok([]));

    const loaded = await load_showcase_period_section("", 1);

    expect(loaded).toEqual(ok(expect.objectContaining({ section: null, next_index: null })));
  });

  it("arama adresinde bölüm yoktur", async () => {
    const loaded = await load_showcase_period_section("q=QA", 0);

    expect(periodRows).not.toHaveBeenCalled();
    expect(loaded).toEqual(ok(expect.objectContaining({ section: null, next_index: null })));
  });

  it("geçersiz yer reddedilir", async () => {
    await expect(load_showcase_period_section("", -1)).resolves.toEqual(
      fail("Arama ve filtre adresi geçersiz."),
    );
    await expect(load_showcase_period_section("", 1.5)).resolves.toEqual(
      fail("Arama ve filtre adresi geçersiz."),
    );
    expect(periodRows).not.toHaveBeenCalled();
  });
});
