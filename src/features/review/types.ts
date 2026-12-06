import type { Maturity, ProductStatus } from "@/shared/product-status";

/** Kuyruk satırının kaynağı: yeni başvuru (products) ya da yayındaki ürün güncellemesi (product_revisions). */
export type ReviewQueueKind = "new_submission" | "revision";

/** URL `status` filtresi değerleri (AC-2.1.1-04). */
export const REVIEW_QUEUE_STATUS_LABELS = {
  pending_review: "İnceleme Bekliyor",
  revision: "Güncelleme incelemede",
} as const;

export type ReviewQueueStatusFilter = keyof typeof REVIEW_QUEUE_STATUS_LABELS;

/**
 * İnceleme kuyruğu URL filtreleri (AC-2.1.1-04).
 *
 * VARSAYIM (T-018 · AC-2.1.1-04):
 * - Ekip filtresi: "Başvuran ekip" tanımı PO kararı bekliyor; bu adımda pasif.
 * - Sprint filtresi: `products.sprint_id` henüz yok; AC'den çıkarılmadı, bu adımda gizli.
 */
export type ReviewQueueFilter = {
  status?: ReviewQueueStatusFilter;
  source?: string;
};

export type ReviewQueueSourceOption = {
  code: string;
  label: string;
};

export type ReviewQueueItem = {
  /** Satırın benzersiz anahtarı: `product:<productId>` ya da `revision:<revisionId>` */
  key: string;
  kind: ReviewQueueKind;
  productId: string;
  revisionId: string | null;
  name: string;
  /**
   * VARSAYIM (T-018 · AC-2.1.1-03): "Başvuran ekip" sütunu için PO kararı bekleniyor.
   * Tech Lead önerisi doğrultusunda geçici olarak Ürün Sahibi ad-soyadı gösterilir.
   */
  applicantName: string | null;
  /** ISO UTC; gönderim tarihi (`submitted_at`), boşsa `updated_at` yedeği. */
  submittedAt: string;
  maturity: Maturity | null;
  sourceCode: string | null;
  sourceLabel: string | null;
  productStatus: ProductStatus;
};

export type ReviewQueueData = {
  items: ReviewQueueItem[];
  sources: ReviewQueueSourceOption[];
};
