/**
 * Yönetim listesinin durum ve tür filtresi (T-128 · AC-8.1.4-04). Seçki listesi gibi sayfa adresinde
 * tutulur (`?status=draft&kind=theme`, ikisi de çoklu). Boş filtre o alanı sınırlamaz.
 */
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

export type CollectionListFilter = { statuses: CollectionStatus[]; kinds: CollectionKind[] };

/** Bilinmeyen kod ve tekrar sessizce atılır; değerler hep aynı sırada döner. */
export function parse_list_filter(raw: {
  [key: string]: string | string[] | undefined;
}): CollectionListFilter {
  const statuses = new Set([raw[STATUS_PARAM]].flat());
  const kinds = new Set([raw[KIND_PARAM]].flat());
  return {
    statuses: COLLECTION_STATUSES.filter((status) => statuses.has(status)),
    kinds: COLLECTION_KINDS.filter((kind) => kinds.has(kind)),
  };
}

export function has_list_filter({ statuses, kinds }: CollectionListFilter): boolean {
  return statuses.length > 0 || kinds.length > 0;
}

export function list_href({ statuses, kinds }: CollectionListFilter): string {
  const params = new URLSearchParams([
    ...statuses.map((status) => [STATUS_PARAM, status]),
    ...kinds.map((kind) => [KIND_PARAM, kind]),
  ]);
  return params.size > 0 ? `${COLLECTIONS_PATH}?${params}` : COLLECTIONS_PATH;
}
