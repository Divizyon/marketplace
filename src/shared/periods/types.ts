/**
 * Dönem (Epic 6 · T-093 · US-6.3.2). Kaynak: `divizyon-veri` `docs/marketplace/donem.md`.
 *
 * Dönem = benzersiz serbest ad ("2025", "2025 Bahar") + başlangıç ve bitiş tarihi. Silinmemiş dönemlerin
 * aralıkları çakışmaz. "Güncel Dönem" saklanmaz: bugünü (Europe/Istanbul) içeren dönemdir, veritabanı
 * okumada hesaplar (`is_current`). Ürün döneme `products.period_id` ile bağlıdır.
 *
 * T-086, T-092, T-094 ve T-095 bu listeyi kullanır.
 */

/** Liste okunamadığında gösterilen metin. */
export const PERIOD_LIST_ERROR = "Dönem listesi şu an okunamadı.";

/** Ad sınırı (Tech Lead, 12 Ara; veritabanında `periods_name_length`). */
export const PERIOD_NAME_MIN = 1;
export const PERIOD_NAME_MAX = 50;

/** `marketplace.public_periods` satırı: silinmemiş dönem. Tarihler `YYYY-MM-DD`. */
export type PeriodOption = {
  id: string;
  name: string;
  starts_on: string;
  ends_on: string;
  /** Bugünü (Europe/Istanbul) içeren dönem: "Güncel Dönem". En fazla bir tane. */
  is_current: boolean;
};
