import type { ProductStatus } from "@/shared/product-status";

/**
 * Düzenleme ekranının durum kuralı (US-1.1.2, ADR v8 §4.4):
 * open: form açık · locked: incelemede, form kilitli · revision: yayında, değişiklikler revizyon
 * olarak kaydedilir (T-006 · US-1.1.5) · archived: düzenleme yok.
 */
export type EditMode = "open" | "locked" | "revision" | "archived";

const EDIT_MODES: Record<ProductStatus, EditMode> = {
  draft: "open", // geri çevrilen kayıtlar da burada (Taslak + rejection_reason)
  unpublished: "open", // AC-2.5.2-01
  pending_review: "locked",
  published: "revision",
  // shortcut: hikayelerde arşivli ürün düzenlemesi tanımsız (çıkarım); Program Ekibi onaylayınca güncellenir.
  archived: "archived",
};

export function getEditMode(status: ProductStatus): EditMode {
  return EDIT_MODES[status];
}
