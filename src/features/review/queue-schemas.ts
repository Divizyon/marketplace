import {
  REVIEW_QUEUE_STATUS_LABELS,
  type ReviewQueueFilter,
  type ReviewQueueStatusFilter,
} from "./queue-types";

export type RawReviewSearchParams = Record<string, string | string[] | undefined>;

const SOURCE_CODE_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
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
 * göre çalışır (PO kararı 7 Ara). `sprint` parametresi okunmaz: Sprint alanı şemaya eklenene
 * kadar gizli (PO kararı 7 Ara; T-013, T-018, T-019 için aynı). AC'den çıkarılmadı.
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

  return filter;
}

export function hasActiveReviewFilters(filter: ReviewQueueFilter): boolean {
  return Boolean(filter.status || filter.source || filter.owner);
}
