"use server";

import { fail, ok, type Result } from "@/shared/result";
import { parseShowcaseQuery, parseUncheckedShowcaseQuery, sameFilters } from "./filters";
import {
  fetchPublishedRows,
  listPublicCoverUrls,
  listPublishedCoverKeys,
  loadShowcaseDictionaries,
  signPublicCoverUrls,
  toShowcasePage,
  type CoverKeys,
  type PublishedRow,
} from "./queries";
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
};

type RowsAndCovers = {
  rows: Result<PublishedRow[]>;
  ids: string[];
  covers: Map<string, string | null>;
  views: Map<string, number> | null;
};

/**
 * Liste satırları ve o satırların kapakları. Kapak anahtarları listeyle aynı anda ön okunur
 * (`coverKeys`); liste dönünce yalnızca imzalama kalır. Ön okuma başarısızsa ya da eksikse sayfadaki
 * ürünlerin kapakları ayrıca okunur. Kapak okunamazsa kartlar yer tutucuyla çizilir.
 * Görüntülenme sayıları (T-140) kapaklarla aynı anda okunur; ayrı bir tur eklemez.
 */
async function loadRowsAndCovers(
  query: ShowcaseQuery,
  coverKeys: Promise<Result<CoverKeys>>,
): Promise<RowsAndCovers> {
  const rows = await fetchPublishedRows(query);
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
  const unchecked = parseUncheckedShowcaseQuery(raw);
  const early = unchecked ? loadRowsAndCovers(unchecked, coverKeys) : null;
  // Sözlük hatasında erken başlayan okumaların reddi sahipsiz kalmasın (hatalar Result döner; önlem).
  coverKeys.catch(() => undefined);
  early?.catch(() => undefined);

  const dictionaries = await loadShowcaseDictionaries();
  if (!dictionaries.ok) return dictionaries;
  const { options, productPeriods } = dictionaries.data;

  const query = parseShowcaseQuery(raw, options);
  const loaded =
    early && unchecked && sameFilters(unchecked, query)
      ? await early
      : await loadRowsAndCovers(query, coverKeys);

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
  });
}
