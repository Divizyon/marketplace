import type { AccessStatsRow } from "./stats";

/** Erişim istatistikleri tablosunda sıralanabilen sayı sütunları (AC-4.3.3-01). */
export type StatsSortKey =
  "qr" | "short_link" | "selection_page" | "total" | "before_event" | "event_day" | "after_event";

export type StatsSort = { key: StatsSortKey; dir: "asc" | "desc" };

/** Varsayılan: en çok açılan ürün üstte (sunucunun döndürdüğü sıra). */
export const DEFAULT_STATS_SORT: StatsSort = { key: "total", dir: "desc" };

/**
 * Ürün satırlarını sıralar. Seçki sayfası satırı ürün olmadığı için her zaman ilk satırda kalır;
 * eşitlikte sunucunun sırası korunur (sort kararlıdır).
 */
export function sort_access_rows(
  rows: readonly AccessStatsRow[],
  { key, dir }: StatsSort,
): AccessStatsRow[] {
  const sign = dir === "asc" ? 1 : -1;
  const page = rows.filter((r) => r.product_id === null);
  const products = rows
    .filter((r) => r.product_id !== null)
    .sort((a, b) => sign * (a[key] - b[key]));
  return [...page, ...products];
}

/** Başlığa tıklama: aynı sütunda yön değişir, yeni sütun en çok açılandan başlar. */
export function next_sort(current: StatsSort, key: StatsSortKey): StatsSort {
  if (current.key !== key) return { key, dir: "desc" };
  return { key, dir: current.dir === "desc" ? "asc" : "desc" };
}
