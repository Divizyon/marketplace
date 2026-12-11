/**
 * Sorgu parametrelerinin çalışma anı doğrulaması (doğrulama kütüphanesi henüz seçilmedi,
 * AGENTS.md · Açık konular; bu yüzden elle). Geçersiz değer 400 üretir.
 */

export const MAX_PAGE_SIZE = 100;
const MAX_OFFSET = 2 ** 31 - 1;

export type ListParams = { page: number; page_size: number; since: string | null };

export type ParseResult<T> = { ok: true; value: T } | { ok: false; message: string };

const POSITIVE_INT = /^[1-9]\d{0,8}$/;
// Saat dilimi zorunlu: `Z` ya da `+03:00`. Dilimsiz değer belirsiz olduğundan reddedilir.
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;
// Date.parse 30 Şubat'ı 2 Mart'a kaydırır; takvim alanları ayrıca denetlenir.
function is_calendar_valid(value: string): boolean {
  const [y, m, d, h, min, sec] = value.match(/\d+/g)!.slice(0, 6).map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d && h < 24 && min < 60 && sec < 60;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parse_list_params(params: URLSearchParams): ParseResult<ListParams> {
  const page = params.get("page");
  const page_size = params.get("page_size");
  const since = params.get("since");

  if (page !== null && !POSITIVE_INT.test(page)) {
    return { ok: false, message: "page 1 veya daha büyük bir tam sayı olmalı." };
  }
  if (page_size !== null && (!POSITIVE_INT.test(page_size) || Number(page_size) > MAX_PAGE_SIZE)) {
    return { ok: false, message: `page_size 1 ile ${MAX_PAGE_SIZE} arasında olmalı.` };
  }
  // Offset RPC'de Postgres int'idir; taşan sayfa 500 değil 400 olmalı.
  const size = page_size === null ? MAX_PAGE_SIZE : Number(page_size);
  if (page !== null && (Number(page) - 1) * size > MAX_OFFSET) {
    return { ok: false, message: "page çok büyük." };
  }
  let since_utc: string | null = null;
  if (since !== null) {
    const time = Date.parse(since);
    if (!ISO_DATE_TIME.test(since) || Number.isNaN(time) || !is_calendar_valid(since)) {
      return {
        ok: false,
        message: "since ISO 8601 tarih-saat olmalı (ör. 2026-12-10T00:00:00Z).",
      };
    }
    since_utc = new Date(time).toISOString();
  }
  return {
    ok: true,
    value: {
      page: page === null ? 1 : Number(page),
      page_size: size,
      since: since_utc,
    },
  };
}

/** UUID olmayan kimlik veritabanına gitmeden "bulunamadı" sayılır. */
export function is_product_id(value: string): boolean {
  return UUID.test(value);
}
