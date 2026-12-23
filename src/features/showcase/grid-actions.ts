"use server";

import { fail, ok, type Result } from "@/shared/result";
import { listUnitCategories, readUnit, unitCategoryCodes } from "@/shared/units/server";
import { UNIT_PARAM } from "@/shared/units/units";
import {
  isPeriodSectionMode,
  parseShowcaseQuery,
  parseUncheckedShowcaseQuery,
  sameFilters,
} from "./filters";
import {
  fetchPeriodRows,
  fetchPublishedRows,
  listPublicCoverUrls,
  withLogoIcons,
  listPublishedCoverKeys,
  loadShowcaseDictionaries,
  searchPublicProfiles,
  signPublicCoverUrls,
  toShowcasePage,
  toShowcaseProducts,
  type CoverKeys,
  type PublishedRow,
} from "./queries";
import type { ShowcasePerson } from "./people-search";
import type { ShowcasePeriod } from "./periods";
import { listProductViews } from "./views";
import type { FilterOptions, PeriodSection, ShowcasePage, ShowcaseQuery } from "./types";

/** Vitrin ana listesinin dönem bölümleri (21 Ara kararı); arama ve kategori sayfasında yoktur. */
export type PeriodSections = {
  /** Yüklenmiş bölümler, en yeni dönem önce. İlk açılışta en fazla bir bölüm. */
  items: PeriodSection[];
  /** Sıradaki dönemin `options.period` içindeki yeri; dönem kalmadıysa `null`. */
  next_index: number | null;
};

export type ShowcaseGridData = {
  /** Filtrede sunulmayan pasif kategoriler de ürün kartında adlarıyla gösterilir. */
  category_labels: Map<string, string>;
  options: FilterOptions;
  query: ShowcaseQuery;
  /**
   * Sayfalı liste (arama, kategori sayfası). Dönem bölümlerinde yüklenmiş bölümlerin ürünleridir
   * (`hasNextPage` hep false): boş sonuç ve hata mesajları aynı yoldan çizilir.
   */
  result: Result<ShowcasePage>;
  /** Dönem bölümleri; arama ve kategori sayfasında `null`. */
  sections: PeriodSections | null;
  covers: Map<string, string | null>;
  /** İkonlar (T-156): logo varsa logo, yoksa kapak. */
  icons: Map<string, string | null>;
  /** Ürün kimliğine göre dönem (AC-6.3.3-01); dönemsiz ürün haritada yoktur. */
  periods: Map<string, ShowcasePeriod>;
  /** Ürün kimliğine göre son 30 günün görüntülenmesi (T-140); okunamazsa `null`, göz ikonu çizilmez. */
  views: Map<string, number> | null;
  /** Arama metni varken (1. sayfada) eşleşen herkese açık kişiler (`marketplace.public_profiles`). */
  people?: ShowcasePerson[];
};

/** Bir dönem bölümü okuması: bölüm (kalan dönemlerin hepsi boşsa `null`), sıradaki yer, kapak, görüntülenme. */
export type PeriodSectionChunk = {
  section: PeriodSection | null;
  next_index: number | null;
  covers: Map<string, string | null>;
  icons: Map<string, string | null>;
  views: Map<string, number> | null;
};

type RowsAndCovers = {
  rows: Result<PublishedRow[]>;
  ids: string[];
  covers: Map<string, string | null>;
  icons: Map<string, string | null>;
  views: Map<string, number> | null;
};

const EMPTY_CHUNK: PeriodSectionChunk = {
  section: null,
  next_index: null,
  covers: new Map(),
  icons: new Map(),
  views: null,
};

/**
 * Seçili birime daraltılmış sorgu (T-145). Birim yoksa (`codes` null) sorgu aynen gider. Kategori
 * seçimi yoksa birimin bütün kategorileri, varsa birimdekilerle kesişimi istenir. Kesişim boşsa
 * null: boş kategori dizisi "süzgeç yok" demektir, bütün ürünler gelirdi; liste boş döner.
 */
async function restrictToUnit(
  query: ShowcaseQuery,
  codes: readonly string[] | null,
): Promise<ShowcaseQuery | null> {
  if (!codes) return query;
  const category =
    query.category.length > 0 ? query.category.filter((c) => codes.includes(c)) : [...codes];
  return category.length > 0 ? { ...query, category } : null;
}

/**
 * Liste satırları ve o satırların kapakları. Kapak anahtarları listeyle aynı anda ön okunur
 * (`coverKeys`); liste dönünce yalnızca imzalama kalır. Ön okuma başarısızsa ya da eksikse sayfadaki
 * ürünlerin kapakları ayrıca okunur. Kapak okunamazsa kartlar yer tutucuyla çizilir.
 * Görüntülenme sayıları (T-140) kapaklarla aynı anda okunur; ayrı bir tur eklemez.
 */
async function loadRowsAndCovers(
  query: ShowcaseQuery,
  coverKeys: Promise<Result<CoverKeys>>,
  unitCodes: Promise<string[] | null>,
): Promise<RowsAndCovers> {
  const narrowed = await restrictToUnit(query, await unitCodes);
  if (!narrowed) return { rows: ok([]), ids: [], covers: new Map(), icons: new Map(), views: null };
  const rows = await fetchPublishedRows(narrowed);
  if (!rows.ok) return { rows, ids: [], covers: new Map(), icons: new Map(), views: null };
  const ids = toShowcasePage(rows.data).products.map((product) => product.id);
  const [covers, views] = await Promise.all([loadCovers(ids, coverKeys), listProductViews(ids)]);
  return { rows, ids, covers, icons: await withLogoIcons(covers), views };
}

/** Kapaklar: ön okunmuş anahtar varsa imzalanır, yoksa (ya da ön okuma başarısızsa) ayrıca okunur. */
async function loadCovers(
  ids: string[],
  coverKeys: Promise<Result<CoverKeys>> | null,
): Promise<Map<string, string | null>> {
  const keys = coverKeys ? await coverKeys : null;
  if (keys?.ok) return signPublicCoverUrls(ids, keys.data);
  const covers = await listPublicCoverUrls(ids);
  return covers.ok ? covers.data : new Map();
}

/**
 * `from` yerinden başlayıp seçimle eşleşen ürünü olan ilk dönem (21 Ara kararı). Dönemler
 * `options.period` sırasıyla (en yeni önce) denenir; filtrenin boşalttığı dönem atlanır, bölüm olmaz.
 * Her dönem tek okumadır (`fetchPeriodRows`, sayfalama yok). Dönemsiz ürünler hiçbir bölüme girmez.
 */
async function loadSectionFrom(
  query: ShowcaseQuery,
  options: FilterOptions,
  from: number,
  unitCodes: readonly string[] | null,
  coverKeys: Promise<Result<CoverKeys>> | null,
): Promise<Result<PeriodSectionChunk>> {
  const periods = options.period;
  const narrowed = await restrictToUnit(query, unitCodes);
  if (!narrowed) return ok(EMPTY_CHUNK);

  for (let index = from; index < periods.length; index += 1) {
    const period = periods[index];
    const rows = await fetchPeriodRows(narrowed, period.value);
    if (!rows.ok) return rows;
    const products = toShowcaseProducts(rows.data, options.platform);
    if (products.length === 0) continue;

    const ids = products.map((product) => product.id);
    const [covers, views] = await Promise.all([loadCovers(ids, coverKeys), listProductViews(ids)]);
    return ok({
      section: { period_id: period.value, name: period.label, products },
      next_index: index + 1 < periods.length ? index + 1 : null,
      covers,
      icons: await withLogoIcons(covers),
      views,
    });
  }
  return ok(EMPTY_CHUNK);
}

/**
 * Filtre seçenekleri ve ürün dönemleri: sözlükler ve birimin kategorileri. Kategori seçenekleri yalnız
 * aktif ve (birim seçiliyse) birimdeki kategorilerdir (T-145).
 */
async function loadOptions(unitCodes: Promise<string[] | null>): Promise<
  Result<{
    options: FilterOptions;
    category_labels: Map<string, string>;
    productPeriods: Map<string, ShowcasePeriod>;
    codes: string[] | null;
  }>
> {
  const [dictionaries, categories, codes] = await Promise.all([
    loadShowcaseDictionaries(),
    listUnitCategories(),
    unitCodes,
  ]);
  if (!dictionaries.ok) return dictionaries;
  const inactive = new Set(
    (categories.ok ? categories.data : []).filter((c) => !c.isActive).map((c) => c.code),
  );
  const options: FilterOptions = {
    ...dictionaries.data.options,
    category: dictionaries.data.options.category.filter(
      (c) => !inactive.has(c.value) && (!codes || codes.includes(c.value)),
    ),
  };
  const category_labels = new Map(
    dictionaries.data.options.category.map(({ value, label }) => [value, label]),
  );
  return ok({ options, category_labels, productPeriods: dictionaries.data.productPeriods, codes });
}

function readParams(search: string) {
  const params = new URLSearchParams(search);
  const raw = Object.fromEntries(
    [...new Set(params.keys())].map((key) => [key, params.getAll(key)]),
  );
  return { params, raw };
}

/**
 * Adresteki dönem artık okunmaz (21 Ara kararı): eski `/?period=<id>` bağlantısı vitrini normal açar.
 * Dönem bölümlerinde sayfa numarası da yoktur.
 */
function withoutPeriod(query: ShowcaseQuery): ShowcaseQuery {
  const cleared = { ...query, period: [] };
  return isPeriodSectionMode(cleared) ? { ...cleared, page: 1 } : cleared;
}

/**
 * Vitrin okumasının sonucu istemciye döner, böylece başarısız istek gezinmeyi düşürmez.
 *
 * Hız (AC-3.4.2-02, TS-F3.4-012): Supabase'e giden sıralı tur sayısı en aza indirilir.
 * - Filtre sözlükleri, liste ve kapak anahtarları aynı anda başlar.
 * - Liste, sözlüğü beklemeden okunan seçimle sorgulanır; sözlük gelince seçim doğrulanır. Adresteki
 *   her değer sözlükte varsa (olağan durum) sonuç olduğu gibi kullanılır. Bilinmeyen bir değer
 *   atıldıysa liste doğrulanmış seçimle yeniden sorgulanır: ekranda yine yalnız doğrulanmış seçimin
 *   sonucu görünür.
 * - Seçili birim (T-145; adres, yoksa çerez) listeyi birimin kategorileriyle süzer; site araması da
 *   vitrine geldiği için aynı süzgeçten geçer. Kategori seçenekleri yalnız aktif ve birimdeki
 *   kategorilerdir. Ekrandaki seçim (`query`) kullanıcının seçimidir, birim kodları eklenmez.
 * - Dönem etiketleri sözlük okumasından gelir, ayrı tur yoktur. Liste dönünce yalnızca kapak imzası
 *   kalır.
 *
 * Dönem bölümleri (aramasız, tek kategori sayfası olmayan ana liste; 21 Ara kararı): dönem listesi
 * sözlükle geldiği için liste ön okunmaz. Seçimle eşleşen ürünü olan ilk dönem okunur; sonrakileri
 * istemci kaydırdıkça `load_showcase_period_section` ile ister.
 */
export async function load_showcase_grid(search: string): Promise<Result<ShowcaseGridData>> {
  if (typeof search !== "string") return fail("Arama ve filtre adresi geçersiz.");

  const { params, raw } = readParams(search);
  const coverKeys = listPublishedCoverKeys();
  const unit = readUnit(params.get(UNIT_PARAM));
  const unitCodes = unit.then(unitCategoryCodes);
  const parsed = parseUncheckedShowcaseQuery(raw);
  const unchecked = parsed ? withoutPeriod(parsed) : null;
  const early =
    unchecked && !isPeriodSectionMode(unchecked)
      ? loadRowsAndCovers(unchecked, coverKeys, unitCodes)
      : null;
  const earlyPeople =
    unchecked && unchecked.q && unchecked.page === 1 ? searchPublicProfiles(unchecked.q) : null;
  // Sözlük hatasında erken başlayan okumaların reddi sahipsiz kalmasın (hatalar Result döner; önlem).
  coverKeys.catch(() => undefined);
  unitCodes.catch(() => undefined);
  early?.catch(() => undefined);
  earlyPeople?.catch(() => undefined);

  const loadedOptions = await loadOptions(unitCodes);
  if (!loadedOptions.ok) return loadedOptions;
  const { options, category_labels, productPeriods, codes } = loadedOptions.data;
  const query = withoutPeriod(parseShowcaseQuery(raw, options));

  const periodsOf = (ids: readonly string[]) => {
    const periods = new Map<string, ShowcasePeriod>();
    for (const id of ids) {
      const period = productPeriods.get(id);
      if (period) periods.set(id, period);
    }
    return periods;
  };

  if (isPeriodSectionMode(query)) {
    const chunk = await loadSectionFrom(query, options, 0, codes, coverKeys);
    if (!chunk.ok) {
      return ok({
        options,
        category_labels,
        query,
        result: chunk,
        sections: null,
        covers: new Map(),
        icons: new Map(),
        periods: new Map(),
        views: null,
      });
    }
    const { section, next_index, covers, icons, views } = chunk.data;
    const products = section?.products ?? [];
    return ok({
      options,
      category_labels,
      query,
      result: ok({ products, hasNextPage: false }),
      sections: { items: section ? [section] : [], next_index },
      covers,
      icons,
      periods: periodsOf(products.map((product) => product.id)),
      views,
      people: [],
    });
  }

  const [loaded, peopleResult] = await Promise.all([
    early && unchecked && sameFilters(unchecked, query)
      ? early
      : loadRowsAndCovers(query, coverKeys, unitCodes),
    query.q && query.page === 1
      ? earlyPeople && unchecked && unchecked.q === query.q && unchecked.page === 1
        ? earlyPeople
        : searchPublicProfiles(query.q)
      : Promise.resolve(ok<ShowcasePerson[]>([])),
  ]);

  return ok({
    options,
    category_labels,
    query,
    result: loaded.rows.ok ? ok(toShowcasePage(loaded.rows.data, options.platform)) : loaded.rows,
    sections: null,
    covers: loaded.covers,
    icons: loaded.icons,
    periods: periodsOf(loaded.ids),
    views: loaded.views,
    people: peopleResult.ok ? peopleResult.data : [],
  });
}

/**
 * Vitrin ana listesinin sıradaki dönem bölümü (21 Ara kararı): istemci listenin sonuna yaklaşınca ister.
 * Adres `load_showcase_grid` ile aynı kurallarla doğrulanır (sözlük, birim; dönem ve sayfa yok sayılır).
 * `from_index`'ten başlayıp seçimle eşleşen ürünü olan ilk dönem döner; kalan dönemlerin hepsi boşsa
 * `section` null, `next_index` null'dır. Arama ya da kategori sayfası adresinde bölüm yoktur.
 */
export async function load_showcase_period_section(
  search: string,
  from_index: number,
): Promise<Result<PeriodSectionChunk>> {
  if (typeof search !== "string" || !Number.isSafeInteger(from_index) || from_index < 0) {
    return fail("Arama ve filtre adresi geçersiz.");
  }

  const { params, raw } = readParams(search);
  const unitCodes = readUnit(params.get(UNIT_PARAM)).then(unitCategoryCodes);
  unitCodes.catch(() => undefined);
  const loadedOptions = await loadOptions(unitCodes);
  if (!loadedOptions.ok) return loadedOptions;
  const { options, codes } = loadedOptions.data;
  const query = withoutPeriod(parseShowcaseQuery(raw, options));
  if (!isPeriodSectionMode(query)) return ok(EMPTY_CHUNK);

  return loadSectionFrom(query, options, from_index, codes, null);
}
