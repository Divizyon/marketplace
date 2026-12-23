import { UNIT_ALL, UNIT_PARAM } from "@/shared/units/units";

/** Vitrindeki ürün listesinin çapası: kategori bağlantıları listeye iner. */
export const PRODUCTS_ANCHOR = "urunler";

/**
 * Kategori bağlantısı vitrini o kategoriyle süzer ve ürün listesine iner. Birim çerezi başka birimin
 * kategorisini düşürmesin diye "Tümü" ile açılır (T-163).
 */
export function category_href(value: string) {
  return `/?${new URLSearchParams({ [UNIT_PARAM]: UNIT_ALL, category: value })}#${PRODUCTS_ANCHOR}`;
}
