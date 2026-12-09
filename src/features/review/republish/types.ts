/**
 * Yeniden gönderim ve yeniden yayın (T-026 · US-2.5.3) tipleri.
 *
 * Kaynak `marketplace.activity_log`'dur: ürün satırındaki gerekçe kolonları yayında ve gönderimde
 * temizlenir, işlem kayıtları ise yalnızca eklenir (divizyon-veri #129, #157). Önceki gerekçeler bu
 * yüzden kayıtlardan okunur.
 */

/** Son yayından kaldırma: `unpublished` kaydı (`details.reason`, `created_at`). */
export type PastUnpublish = {
  reason: string | null;
  unpublished_at: string;
};

/** Önceki geri çevirme: `rejected` kaydı (`details.reason`, `created_at`). */
export type PastRejection = {
  reason: string | null;
  rejected_at: string;
};

/**
 * İncelemedeki ürünün yeniden gönderim bilgisi. Ürün `pending_review` değilse ya da son gönderim
 * kaydının giriş durumu `unpublished` değilse `is_resubmission: false`.
 */
export type ResubmissionInfo =
  | { is_resubmission: false }
  | {
      is_resubmission: true;
      /** Kaldırma kaydı okunamazsa ya da yoksa `null`. */
      unpublish: PastUnpublish | null;
      /**
       * Son kaldırmadan sonraki retler; en yeniden eskiye, en fazla `PAST_REJECTION_LIMIT` kayıt.
       * Kaldırma kaydı yoksa boş.
       */
      rejections: PastRejection[];
    };

/** Ürün kimliği → son `published` kaydının `created_at`'i (güncel yayın tarih-saati). */
export type LastPublishedAt = Record<string, string>;

export const PAST_REJECTION_LIMIT = 5;
