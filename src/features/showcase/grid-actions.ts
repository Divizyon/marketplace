"use server";

import { fail, ok, type Result } from "@/shared/result";
import { listUnitCategories, readUnit, unitCategoryCodes } from "@/shared/units/server";
import { UNIT_PARAM } from "@/shared/units/units";
import { parseShowcaseQuery, parseUncheckedShowcaseQuery, sameFilters } from "./filters";
import {
  fetchPublishedRows,
  listPublicCoverUrls,
  listPublishedCoverKeys,
  loadShowcaseDictionaries,
  searchPublicProfiles,
  signPublicCoverUrls,
  toShowcasePage,
  type CoverKeys,
  type PublishedRow,
} from "./queries";
import type { ShowcasePerson } from "./people-search";
import type { ShowcasePeriod } from "./periods";
import { listProductViews } from "./views";
import type { FilterOptions, ShowcasePage, ShowcaseQuery } from "./types";

export type ShowcaseGridData = {
  options: FilterOptions;
  query: ShowcaseQuery;
  result: Result<ShowcasePage>;
  covers: Map<string, string | null>;
  /** Ürün kimliğine göre dönem (AC-6.3.3-01); dönemsiz ürün haritada yoktur. */
  periods: Map<string, ShowcasePeriod>;
  /** Ürün kimliğine göre son 30 günün görüntülenmesi (T-140); okunamazsa `null`, göz ikonu çizilmez. */
  views: Map<string, number> | null;
  /** Arama metni varken (1. sayfada) eşleşen herkese açık kişiler (`marketplace.public_profiles`). */
  people?: ShowcasePerson[];
};

type RowsAndCovers = {
  rows: Result<PublishedRow[]>;
  ids: string[];
  covers: Map<string, string | null>;
  views: Map<string, number> | null;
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
  if (!narrowed) return { rows: ok([]), ids: [], covers: new Map(), views: null };
  const rows = await fetchPublishedRows(narrowed);
  if (!rows.ok) return { rows, ids: [], covers: new Map(), views: null };
  const ids = toShowcasePage(rows.data).products.map((product) => product.id);
  const [covers, views] = await Promise.all([loadCovers(ids, coverKeys), listProductViews(ids)]);
  return { rows, ids, covers, views };
}

async function loadCovers(
  ids: string[],
  coverKeys: Promise<Result<CoverKeys>>,
): Promise<Map<string, string | null>> {
  const keys = await coverKeys;
  if (keys.ok) return signPublicCoverUrls(ids, keys.data);
  const covers = await listPublicCoverUrls(ids);
  return covers.ok ? covers.data : new Map();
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
 */
export async function load_showcase_grid(search: string): Promise<Result<ShowcaseGridData>> {
  if (typeof search !== "string") return fail("Arama ve filtre adresi geçersiz.");

  const params = new URLSearchParams(search);
  const raw = Object.fromEntries(
    [...new Set(params.keys())].map((key) => [key, params.getAll(key)]),
  );

  const coverKeys = listPublishedCoverKeys();
  const unit = readUnit(params.get(UNIT_PARAM));
  const unitCodes = unit.then(unitCategoryCodes);
  const unchecked = parseUncheckedShowcaseQuery(raw);
  const early = unchecked ? loadRowsAndCovers(unchecked, coverKeys, unitCodes) : null;
  const earlyPeople =
    unchecked && unchecked.q && unchecked.page === 1 ? searchPublicProfiles(unchecked.q) : null;
  // Sözlük hatasında erken başlayan okumaların reddi sahipsiz kalmasın (hatalar Result döner; önlem).
  coverKeys.catch(() => undefined);
  unitCodes.catch(() => undefined);
  early?.catch(() => undefined);
  earlyPeople?.catch(() => undefined);

  const [dictionaries, categories, codes] = await Promise.all([
    loadShowcaseDictionaries(),
    listUnitCategories(),
    unitCodes,
  ]);
  if (!dictionaries.ok) return dictionaries;
  const { productPeriods } = dictionaries.data;
  // Kategori seçenekleri: yalnız aktif ve (birim seçiliyse) birimdeki kategoriler (T-145).
  const inactive = new Set(
    (categories.ok ? categories.data : []).filter((c) => !c.isActive).map((c) => c.code),
  );
  const options: FilterOptions = {
    ...dictionaries.data.options,
    category: dictionaries.data.options.category.filter(
      (c) => !inactive.has(c.value) && (!codes || codes.includes(c.value)),
    ),
  };

  const query = parseShowcaseQuery(raw, options);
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

  const periods = new Map<string, ShowcasePeriod>();
  for (const id of loaded.ids) {
    const period = productPeriods.get(id);
    if (period) periods.set(id, period);
  }

  return ok({
    options,
    query,
    result: loaded.rows.ok ? ok(toShowcasePage(loaded.rows.data, options.platform)) : loaded.rows,
    covers: loaded.covers,
    periods,
    views: loaded.views,
    people: peopleResult.ok ? peopleResult.data : [],
  });
}
