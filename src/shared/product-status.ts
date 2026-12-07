/**
 * Durum ve olgunluk kodları — iki AYRI küme, karıştırılmaz (AGENTS.md · Ürün kuralları).
 * Durum kodları İngilizcedir (Ortak Şema ve Yetki · K-09, 4 Ara Tech Lead görüşmesi); etiketler Türkçe.
 */
export const PRODUCT_STATUS_LABELS = {
  draft: "Taslak",
  pending_review: "İnceleme Bekliyor",
  published: "Yayında",
  unpublished: "Yayından Kaldırıldı",
  archived: "Arşivlendi",
} as const;

export type ProductStatus = keyof typeof PRODUCT_STATUS_LABELS;

export const MATURITY_LABELS = {
  demo: "Demo",
  beta: "Beta",
  live: "Yayında",
  discontinued: "Durduruldu",
} as const;

export type Maturity = keyof typeof MATURITY_LABELS;
