import { PUBLIC_COLLECTION_PATH } from "./paths";
import {
  COLLECTION_FILTER_KEYS,
  type CollectionFilterKey,
  type CollectionFilterOptions,
  type CollectionQuery,
} from "./public-types";

/**
 * Koleksiyon içi arama ve filtreler sayfa adresinde tutulur. Parametre adları vitrinle aynıdır
 * (`features/showcase/filters.ts`); sıralama yoktur, ürünler koleksiyonun kendi sırasındadır.
 * Saf modüldür: sunucu ve istemci birlikte kullanır.
 */
export const COLLECTION_FILTER_LABELS: Record<CollectionFilterKey, string> = {
  category: "Kategori",
  maturity: "Olgunluk Seviyesi",
  platform: "Platform",
};

/** Arama metni üst sınırı; `list_public_products` de aynı sınırı uygular. */
export const COLLECTION_QUERY_MAX = 100;

export const EMPTY_COLLECTION_QUERY: CollectionQuery = {
  q: "",
  category: [],
  maturity: [],
  platform: [],
  page: 1,
};

export type RawParams = { [key: string]: string | string[] | undefined };

const all = (value: string | string[] | undefined): string[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

/** Koleksiyonda karşılığı olmayan filtre değeri atılır; geçersiz sayfa 1 sayılır. */
export function parse_collection_query(
  raw: RawParams,
  options: CollectionFilterOptions,
): CollectionQuery {
  const pick = (key: CollectionFilterKey) => {
    const wanted = new Set(all(raw[key]));
    return options[key].map((option) => option.value).filter((value) => wanted.has(value));
  };
  return {
    q: parse_search(raw),
    category: pick("category"),
    maturity: pick("maturity"),
    platform: pick("platform"),
    page: parse_page(all(raw.page)[0]),
  };
}

/** Boşluklar teke iner; sınır kod noktası sayısıdır (Postgres `char_length` ile aynı). */
export function parse_search(raw: RawParams): string {
  const text = (all(raw.q)[0] ?? "").replace(/\s+/g, " ").trim();
  return Array.from(text).slice(0, COLLECTION_QUERY_MAX).join("").trim();
}

function parse_page(value: string | undefined): number {
  const page = value && /^\d+$/.test(value) ? Number(value) : 1;
  return Number.isSafeInteger(page) && page >= 1 ? page : 1;
}

export function has_filters(query: CollectionQuery): boolean {
  return COLLECTION_FILTER_KEYS.some((key) => query[key].length > 0);
}

/** Boş arama ve 1. sayfa adrese yazılmaz. */
export function collection_href(slug: string, query: CollectionQuery): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  for (const key of COLLECTION_FILTER_KEYS) {
    for (const value of query[key]) params.append(key, value);
  }
  if (query.page > 1) params.set("page", String(query.page));
  const search = params.toString();
  return PUBLIC_COLLECTION_PATH(slug) + (search ? `?${search}` : "");
}
