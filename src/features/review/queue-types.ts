import type { Maturity, ProductStatus } from "@/shared/product-status";
import type { SprintOption } from "@/shared/sprints/types";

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
 * - Ürün Sahibi filtresi (`owner=<user_id>`): AC'deki "ekibe göre" filtresi Ürün Sahibi'ne göre
 *   çalışır (PO kararı 7 Ara).
 * - Sprint filtresi (`sprint=<ortak.sprints.id>`, PO kararı 10 Ara): seçenekler ürün formuyla aynı
 *   başlamış sprint listesidir (`shared/sprints`). Filtre yokken sprint bilgisi olmayan satırlar da
 *   görünür (Tech Lead, 10 Ara).
 */
export type ReviewQueueFilter = {
  status?: ReviewQueueStatusFilter;
  source?: string;
  /** Ürün Sahibi'nin `ortak.users.id` değeri (küçük harfli UUID). */
  owner?: string;
  /** `ortak.sprints.id`; yalnız başlamış sprint listesindeyse uygulanır. */
  sprint?: number;
  /** Ürün adı ya da slug araması (`q`); doğrulanmış, boşsa yok. */
  q?: string;
};

export type ReviewQueueSourceOption = {
  code: string;
  label: string;
};

/** Ürün Sahibi filtresi seçeneği; kuyruktaki ürünlerin sahiplerinden üretilir. */
export type ReviewQueueOwnerOption = {
  userId: string;
  label: string;
};

export type ReviewQueueItem = {
  /** Satırın benzersiz anahtarı: `product:<productId>` ya da `revision:<revisionId>` */
  key: string;
  kind: ReviewQueueKind;
  isResubmission?: boolean;
  productId: string;
  revisionId: string | null;
  name: string;
  /** Ürün Sahibi (`product_members.is_owner = true`) kullanıcı kimliği; bulunamazsa null. */
  ownerUserId: string | null;
  /** Ürün Sahibi ad-soyadı (`ortak.users`); okunamazsa null (PO kararı 7 Ara). */
  ownerName: string | null;
  /**
   * Oturumdaki kişi ürünün ekibinde: "Kendi ekibiniz" rozeti, önizlemede onay ve ret pasif
   * (PO 10 Ara). Yalnız listReviewQueue doldurur; okunamazsa false.
   */
  isOwnTeam?: boolean;
  /** ISO UTC; gönderim tarihi (`submitted_at`), boşsa `updated_at` yedeği. */
  submittedAt: string;
  maturity: Maturity | null;
  sourceCode: string | null;
  sourceLabel: string | null;
  /** `products.sprint_id`; yayındaki ürünün (revizyonda da) değeri. */
  sprintId: number | null;
  /** Başlamış sprint listesindeki etiket; değer yoksa ya da listede bulunmazsa null. */
  sprintLabel: string | null;
  productStatus: ProductStatus;
};

export type ReviewQueueData = {
  items: ReviewQueueItem[];
  sources: ReviewQueueSourceOption[];
  owners: ReviewQueueOwnerOption[];
  /** Sprint filtresi seçenekleri; liste okunamadıysa null (filtre devre dışı). */
  sprints: SprintOption[] | null;
  /** Gerçekten uygulanan filtre: listede olmayan ya da okunamayan sprint kimliği çıkarılmış hâli. */
  filter: ReviewQueueFilter;
};
