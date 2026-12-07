import type { ProductStatus } from "@/shared/product-status";

/**
 * Taslak silme kuralı (US-1.1.4 · AC-1.1.4-01, ADR v8 §4.2): yalnızca Taslak durumundaki ürün ve
 * yalnızca Ürün Sahibi siler. Geri çevrilmiş ürün de `draft`'tır (Taslak + rejection_reason), silinebilir.
 * Düğme görünürlüğü içindir; güvenlik sunucuda (requireProductOwner) ve veritabanı fonksiyonundadır.
 */
export function canDeleteProduct(status: ProductStatus, isOwner: boolean): boolean {
  return status === "draft" && isOwner;
}
