/**
 * Durum ve olgunluk kodları — iki AYRI küme, karıştırılmaz (AGENTS.md · Ürün kuralları).
 * Durum kodları users şemasındaki vitrin sözlüğüyle aynıdır (ADR v8 §4.6); çevrilmez.
 */
export const PRODUCT_STATUS_LABELS = {
  taslak: "Taslak",
  inceleme_bekliyor: "İnceleme Bekliyor",
  yayinda: "Yayında",
  yayindan_kaldirildi: "Yayından Kaldırıldı",
  arsivlendi: "Arşivlendi",
} as const;

export type ProductStatus = keyof typeof PRODUCT_STATUS_LABELS;

export const MATURITY_LABELS = {
  demo: "Demo",
  beta: "Beta",
  live: "Yayında",
  discontinued: "Durduruldu",
} as const;

export type Maturity = keyof typeof MATURITY_LABELS;
