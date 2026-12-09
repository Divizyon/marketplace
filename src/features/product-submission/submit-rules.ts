import type { ProductStatus } from "@/shared/product-status";

/**
 * İncelemeye gönderilebilen durumlar: Taslak ve Yayından Kaldırıldı (T-025 · AC-2.5.2-01, 02).
 * Arayüz ve action aynı kuralı kullanır; asıl kapı `submit_product`'tır (Veri #157).
 */
export function canSubmitFrom(status: ProductStatus): boolean {
  return status === "draft" || status === "unpublished";
}
