import {
  REVIEW_QUEUE_STATUS_LABELS,
  type ReviewQueueFilter,
  type ReviewQueueStatusFilter,
} from "./types";

export type RawReviewSearchParams = Record<string, string | string[] | undefined>;

const SOURCE_CODE_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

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
 * VARSAYIM (T-018 · AC-2.1.1-04): `team` (PO kararı bekleniyor) ve `sprint`
 * (`products.sprint_id` henüz yok) parametreleri henüz etkin değil.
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

  return filter;
}

export function hasActiveReviewFilters(filter: ReviewQueueFilter): boolean {
  return Boolean(filter.status || filter.source);
}
