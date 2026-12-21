import { parseSearch } from "@/shared/ui/list-search";
import {
  REVIEW_QUEUE_STATUS_LABELS,
  type ReviewQueueFilter,
  type ReviewQueueStatusFilter,
} from "./queue-types";

export type RawReviewSearchParams = Record<string, string | string[] | undefined>;

const SOURCE_CODE_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
/** Pozitif tam sayı (`ortak.sprints.id`, bigint); baştaki sıfır ve işaret kabul edilmez; en çok 15 hane (Number.MAX_SAFE_INTEGER altında). */
const SPRINT_ID_PATTERN = /^[1-9][0-9]{0,14}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function firstValue(raw: string | string[] | undefined): string | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function isReviewQueueStatusFilter(value: string): value is ReviewQueueStatusFilter {
  return Object.hasOwn(REVIEW_QUEUE_STATUS_LABELS, value);
}

/**
 * URL arama parametrelerini çalışma anında doğrular (AC-2.1.1-04).
 * Geçersiz ya da tanınmayan değerler sessizce yok sayılır.
 *
 * `owner` Ürün Sahibi'nin kullanıcı kimliğidir (UUID); "ekibe göre" filtresi Ürün Sahibi'ne
 * göre çalışır (PO kararı 7 Ara). `sprint` `ortak.sprints.id`'dir (pozitif tam sayı); başlamış
 * sprint listesinde olup olmadığı sorguda denetlenir (PO kararı 10 Ara).
 */
export function parseReviewQueueFilter(raw: RawReviewSearchParams): ReviewQueueFilter {
  const filter: ReviewQueueFilter = {};

  const status = firstValue(raw.status);
  if (status && isReviewQueueStatusFilter(status)) {
    filter.status = status;
  }

  const source = firstValue(raw.source);
  if (source && SOURCE_CODE_PATTERN.test(source)) {
    filter.source = source;
  }

  const owner = firstValue(raw.owner);
  if (owner && UUID_PATTERN.test(owner)) {
    filter.owner = owner.toLowerCase();
  }

  const sprint = firstValue(raw.sprint);
  if (sprint && SPRINT_ID_PATTERN.test(sprint)) {
    filter.sprint = Number(sprint);
  }

  const q = parseSearch(raw.q);
  if (q) filter.q = q;

  return filter;
}

export function hasActiveReviewFilters(filter: ReviewQueueFilter): boolean {
  return Boolean(filter.status || filter.source || filter.owner || filter.sprint || filter.q);
}
