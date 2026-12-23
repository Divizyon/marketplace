/** Sözlükte üç birimin her birinde ayrı kodla bulunan kategorinin adı. */
export const OTHER_CATEGORY_LABEL = "Diğer";

export function category_label(code: string | null, label: string | null | undefined): string {
  return code ? label?.trim() || OTHER_CATEGORY_LABEL : "";
}
