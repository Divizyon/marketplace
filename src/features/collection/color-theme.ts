/**
 * Koleksiyonun renk teması (AC-8.1.1-01, AC-8.2.1-01): DESIGN.md §2'deki iki tema, aynı kodlarla.
 * `null`: tema seçilmemiştir, koleksiyon ziyaretçinin kendi temasıyla görünür. Kolon serbest metindir;
 * listeyi sunucu denetler.
 */
export const COLLECTION_COLOR_THEMES = ["light", "dark"] as const;
export type CollectionColorTheme = (typeof COLLECTION_COLOR_THEMES)[number];

export const COLOR_THEME_LABELS: Record<CollectionColorTheme | "", string> = {
  "": "Ziyaretçinin teması",
  light: "Açık",
  dark: "Koyu",
};

/** Listede olmayan kayıt, seçim yapılmamış sayılır. */
export function read_color_theme(value: string | null | undefined): CollectionColorTheme | null {
  return COLLECTION_COLOR_THEMES.find((theme) => theme === value) ?? null;
}
