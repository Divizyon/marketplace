/**
 * Yönetim listesinin durum ve tür filtresi (T-128 · AC-8.1.4-04). Seçki listesi gibi sayfa adresinde
 * tutulur (`?status=draft&kind=theme`, ikisi de çoklu). Boş filtre o alanı sınırlamaz.
 */
import { parseSearch, SEARCH_PARAM } from "@/shared/ui/list-search";
import { COLLECTIONS_PATH } from "./paths";
import {
  COLLECTION_KINDS,
  COLLECTION_STATUS_LABELS,
  type CollectionKind,
  type CollectionStatus,
} from "./types";

export const STATUS_PARAM = "status";
export const KIND_PARAM = "kind";
export const COLLECTION_STATUSES = Object.keys(COLLECTION_STATUS_LABELS) as CollectionStatus[];

export type CollectionListFilter = {
  statuses: CollectionStatus[];
  kinds: CollectionKind[];
  /** Başlık araması (`q`); doğrulanmış, yalnız doluyken vardır. */
  q?: string;
};

/** Bilinmeyen kod ve tekrar sessizce atılır; değerler hep aynı sırada döner. */
export function parse_list_filter(raw: {
  [key: string]: string | string[] | undefined;
}): CollectionListFilter {
  const statuses = new Set([raw[STATUS_PARAM]].flat());
  const kinds = new Set([raw[KIND_PARAM]].flat());
  const q = parseSearch(raw[SEARCH_PARAM]);
  return {
    statuses: COLLECTION_STATUSES.filter((status) => statuses.has(status)),
    kinds: COLLECTION_KINDS.filter((kind) => kinds.has(kind)),
    ...(q ? { q } : {}),
  };
}

export function has_list_filter({ statuses, kinds, q }: CollectionListFilter): boolean {
  return statuses.length > 0 || kinds.length > 0 || Boolean(q);
}

export function list_href({ statuses, kinds, q }: CollectionListFilter): string {
  const params = new URLSearchParams([
    ...statuses.map((status) => [STATUS_PARAM, status]),
    ...kinds.map((kind) => [KIND_PARAM, kind]),
    ...(q ? [[SEARCH_PARAM, q]] : []),
  ]);
  return params.size > 0 ? `${COLLECTIONS_PATH}?${params}` : COLLECTIONS_PATH;
}
