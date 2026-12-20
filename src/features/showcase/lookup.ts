import type { ProductDetailData } from "@/shared/product-detail/ProductDetail";
import { parseVideoUrl } from "@/shared/product-rules/links";

/**
 * Vitrin ürün sayfasının sonucu (AC-3.1.1-04, AC-1.1.4-04):
 *  - found:     Yayında veya Arşivlendi → detay açılır
 *  - not_found: kayıt yok, silinmiş; Taslak, İnceleme Bekliyor ve Yayından Kaldırıldı → 404
 * Satır `marketplace.public_products` görünümünden gelir. Görünüm silinmiş ürünü döndürmez ve
 * `is_deleted` alanı vermez: silinmiş ürün kayıtsız adresten ayırt edilemez, 404'e düşer.
 * Durum kontrolü burada yine yapılır: görünümün tipi `status`'u serbest metin verir ve vitrin,
 * görünüm ileride genişlese bile yalnızca Yayında ve Arşivlendi ürünü açar.
 */
export type ProductLookup =
  | {
      kind: "found";
      productId: string;
      product: ProductDetailData;
      /** Platform kodları (`platforms.code`, sözlük sırasıyla); etiketler sözlükten okunur (T-001). */
      platforms: string[];
      /** Partner kimliği (`partners.id`); adı sözlükten okunur. */
      partnerId: string | null;
      /** Tanıtım videosu (AC-3.2.1-02): tek tip YouTube/Loom/Vimeo adresi; yoksa ya da kurala uymuyorsa `null`. */
      videoUrl: string | null;
      /** Destek e-postası (AC-3.2.1-03); yoksa ya da biçimi bozuksa `null`. */
      supportEmail: string | null;
    }
  | { kind: "not_found" };

// Görünüm kolonları üretilen tipte hep nullable gelir; içerik alanları taslakta da boş olabilir (şema v1).
export type PublicProductRow = {
  id: string;
  name: string | null;
  summary: string | null;
  description: string | null;
  category: string | null;
  platform: string | null;
  platforms?: string[] | null;
  partner_id: string | null;
  maturity: ProductDetailData["maturity"];
  status: string | null;
  updated_at: string | null;
  video_url: string | null;
  support_email: string | null;
};

// Kayıtta e-posta biçimi doğrulanır (AC-1.3.2-02). Burada yalnızca `mailto:` adresini bozabilecek
// değer elenir: boşluk, birden çok @, sorgu ve yol karakterleri (AC-3.2.1-04: bozuk bağlantı yok).
const DISPLAYABLE_EMAIL = /^[^\s@?&#/\\<>"]+@[^\s@?&#/\\<>"]+\.[^\s@?&#/\\<>"]+$/;

function toSupportEmail(raw: string | null): string | null {
  const value = raw?.trim();
  return value && DISPLAYABLE_EMAIL.test(value) ? value : null;
}

export function toLookup(row: PublicProductRow | null): ProductLookup {
  if (!row) return { kind: "not_found" };
  if (row.status !== "published" && row.status !== "archived") return { kind: "not_found" };
  // Tabloda `updated_at` zorunludur; görünüm tipi nullable gösterir. Tarihsiz satır gösterilmez.
  if (!row.updated_at) return { kind: "not_found" };

  const platforms =
    Array.isArray(row.platforms) && row.platforms.length > 0
      ? row.platforms
      : row.platform
        ? [row.platform]
        : [];
  return {
    kind: "found",
    productId: row.id,
    platforms,
    partnerId: row.partner_id,
    videoUrl: (row.video_url && parseVideoUrl(row.video_url)?.url) || null,
    supportEmail: toSupportEmail(row.support_email),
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
