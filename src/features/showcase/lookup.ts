import type { ProductDetailData } from "@/shared/product-detail/ProductDetail";
import type { ProductStatus } from "@/shared/product-status";

/**
 * Vitrin ürün sayfasının sonucu (AC-3.1.1-04, AC-1.1.4-04):
 *  - found:     Yayında veya Arşivlendi → detay açılır
 *  - deleted:   silinmiş ürün → "Ürün bulunamadı" ekranı
 *  - not_found: kayıt yok; Taslak, İnceleme Bekliyor ve Yayından Kaldırıldı → 404
 */
export type ProductLookup =
  { kind: "found"; product: ProductDetailData } | { kind: "deleted" } | { kind: "not_found" };

// İçerik alanları taslakta boş olabilir (şema v1); Yayında/Arşivlendi üründe gönderim denetimi doldurur.
export type PublicProductRow = {
  name: string | null;
  summary: string | null;
  description: string | null;
  category: string | null;
  maturity: ProductDetailData["maturity"];
  status: ProductStatus;
  updated_at: string;
  is_deleted: boolean;
};

export function toLookup(row: PublicProductRow | null): ProductLookup {
  if (!row) return { kind: "not_found" };
  if (row.is_deleted) return { kind: "deleted" };
  if (row.status !== "published" && row.status !== "archived") return { kind: "not_found" };

  return {
    kind: "found",
    product: {
      name: row.name ?? "",
      summary: row.summary ?? "",
      description: row.description ?? "",
      category: row.category ?? "",
      maturity: row.maturity,
      updatedAt: row.updated_at,
      isArchived: row.status === "archived",
    },
  };
}
