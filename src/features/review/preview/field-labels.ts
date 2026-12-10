import { FIELD_LABELS } from "@/shared/product-rules/fields";
import type { RevisionField } from "@/shared/revision/revision-fields";

/** Önizleme ile ret formunda aynı revizyon alanı adları kullanılır. */
export function revisionFieldLabel(field: RevisionField | "images"): string {
  if (field === "images") return "Görseller";
  if (field === "links") return "Bağlantılar";
  return field === "video_url" ? "Tanıtım videosu" : FIELD_LABELS[field];
}
