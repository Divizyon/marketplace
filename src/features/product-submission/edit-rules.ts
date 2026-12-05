import type { ProductStatus } from "@/shared/product-status";

/**
 * Düzenleme ekranının durum kuralı (US-1.1.2, ADR v8 §4.4):
 * open: form açık · locked: incelemede, form kilitli · redirect: yayında, revizyon akışı (T-006) · archived: düzenleme yok.
 */
export type EditMode = "open" | "locked" | "redirect" | "archived";

const EDIT_MODES: Record<ProductStatus, EditMode> = {
  draft: "open", // geri çevrilen kayıtlar da burada (Taslak + rejection_reason)
  unpublished: "open", // AC-2.5.2-01
  pending_review: "locked",
  published: "redirect",
  // shortcut: hikayelerde arşivli ürün düzenlemesi tanımsız (çıkarım); Program Ekibi onaylayınca güncellenir.
  archived: "archived",
};

export function getEditMode(status: ProductStatus): EditMode {
  return EDIT_MODES[status];
}
