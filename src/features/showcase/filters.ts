import type { FilterKey, FilterOptions, ShowcaseQuery, SortKey } from "./types";

/**
 * Vitrin filtre ve sıralama durumu sayfa adresinde tutulur (AC-3.4.1-03). Saf modüldür: hem sunucu
 * bileşeni hem istemci formu kullanır. Parametre adları sözlük alan adlarıdır; `q` arama (T-032)
 * için ayrılmıştır.
 *
 * Teknoloji ve Sprint filtreleri yok: ürün teknolojileri için açık görünüm henüz yok (divizyon-veri
 * migration'ı bekliyor), sprint alanı ise ortak şemayı bekliyor (AGENTS.md · Açık konular).
 */
export const FILTER_KEYS = ["category", "maturity", "platform", "source"] as const;

export const FILTER_LABELS: Record<FilterKey, string> = {
  category: "Kategori",
  maturity: "Olgunluk Seviyesi",
  platform: "Platform",
  source: "Kaynak",
};

export const SORT_LABELS: Record<SortKey, string> = {
  newest: "En Yeni",
  updated: "Son Güncellenen",
  name: "Ada Göre (A–Z)",
};

export const DEFAULT_SORT: SortKey = "newest";

export const SORT_PARAM = "sort";

type RawParams = { [key: string]: string | string[] | undefined };

function all(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function isSortKey(value: string | undefined): value is SortKey {
  return value !== undefined && Object.hasOwn(SORT_LABELS, value);
}

/**
 * Adresten filtre ve sıralama okur. Değerler sözlük kodlarıyla doğrulanır: bilinmeyen kod ve tekrar
 * sessizce atılır, sıra sözlükteki sıradır (aynı seçim hep aynı adresi üretir). Geçersiz sıralama
 * varsayılana düşer.
 */
export function parseShowcaseQuery(raw: RawParams, options: FilterOptions): ShowcaseQuery {
  const pick = (key: FilterKey) => {
    const wanted = new Set(all(raw[key]));
    return options[key].map((o) => o.value).filter((code) => wanted.has(code));
  };
  const sort = all(raw[SORT_PARAM])[0];
  return {
    category: pick("category"),
    maturity: pick("maturity"),
    platform: pick("platform"),
    source: pick("source"),
    sort: isSortKey(sort) ? sort : DEFAULT_SORT,
  };
}

export function hasActiveFilters(query: ShowcaseQuery): boolean {
  return FILTER_KEYS.some((key) => query[key].length > 0);
}

/** Vitrin adresi. Varsayılan sıralama adrese yazılmaz. */
export function showcaseHref(query: ShowcaseQuery): string {
  const q = new URLSearchParams();
  for (const key of FILTER_KEYS) for (const code of query[key]) q.append(key, code);
  if (query.sort !== DEFAULT_SORT) q.set(SORT_PARAM, query.sort);
  const s = q.toString();
  return s ? `/?${s}` : "/";
}

/** Tek bir filtre değerini kaldıran adres (AC-3.4.1-02). */
export function withoutFilter(query: ShowcaseQuery, key: FilterKey, code: string): string {
  return showcaseHref({ ...query, [key]: query[key].filter((c) => c !== code) });
}

/** "Filtreleri Temizle": tüm filtreler kalkar, sıralama tercihi korunur. */
export function withoutAllFilters(query: ShowcaseQuery): string {
  return showcaseHref({ category: [], maturity: [], platform: [], source: [], sort: query.sort });
}
