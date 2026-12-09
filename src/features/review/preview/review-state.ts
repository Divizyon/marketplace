import type { ProductStatus } from "@/shared/product-status";
import type { PreviewState } from "./types";

export const NOTICE_SUBMISSION_WITHDRAWN =
  "Bu başvuru artık incelemede değil: ürün ekibi geri çekmiş ya da başvuru karara bağlanmış. Onay ve ret yapılamaz.";
export const NOTICE_REVISION_WITHDRAWN =
  "Ürün ekibi bu güncellemeyi geri çekti. Onay ve ret yapılamaz.";
export const NOTICE_REVISION_CLOSED =
  "Bu güncelleme artık incelemede değil (karara bağlanmış ya da iptal edilmiş). Onay ve ret yapılamaz.";
export const NOTICE_NOTHING_PENDING = "Bu ürün için incelemede bekleyen bir başvuru yok.";

/**
 * Sayfa açılışındaki durumdan önizleme kararını verir (AC-2.2.1-04). Canlı izleme yok: kontrol
 * yalnızca açılışta yapılır; asıl koruma T-020/T-021'deki koşullu güncellemededir.
 *  - Ürün `pending_review` → ilk yayın başvurusu, işlem yapılabilir.
 *  - Ürün `published` + son revizyon `pending` → revizyon, işlem yapılabilir.
 *  - Ürün `published` + son revizyon başka durumda → revizyon, pasif.
 *  - Ürün `draft` → başvuru geri çekilmiş (ya da geri çevrilmiş), pasif.
 *  - Diğer durumlar → bekleyen başvuru yok, pasif.
 * Revizyon durum kodları `product_revisions.status` check kısıtındandır (şema v2.1).
 */
export function resolvePreviewState(
  status: ProductStatus,
  latestRevisionStatus: string | null,
): PreviewState {
  if (status === "pending_review") return { kind: "submission", actionable: true, notice: null };

  if (status === "published" && latestRevisionStatus) {
    if (latestRevisionStatus === "pending") {
      return { kind: "revision", actionable: true, notice: null };
    }
    return {
      kind: "revision",
      actionable: false,
      notice:
        latestRevisionStatus === "withdrawn" ? NOTICE_REVISION_WITHDRAWN : NOTICE_REVISION_CLOSED,
    };
  }

  if (status === "draft") {
    return { kind: "submission", actionable: false, notice: NOTICE_SUBMISSION_WITHDRAWN };
  }
  return { kind: "submission", actionable: false, notice: NOTICE_NOTHING_PENDING };
}
