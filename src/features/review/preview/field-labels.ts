import { FIELD_LABELS } from "@/shared/product-rules/fields";
import type { RevisionField } from "@/shared/revision/revision-fields";

/**
 * Revizyon alanının Türkçe adı (yan paneldeki değişen alanlar ve ret formundaki işaretler).
 * `video_url` ürün alanı kurallarında (ProductDraft) yok; adı ürün ekibinin formundaki ve ret
 * notundaki ile aynı.
 */
export function revisionFieldLabel(field: RevisionField): string {
  return field === "video_url" ? "Tanıtım videosu" : FIELD_LABELS[field];
}
