/** Vitrindeki ürün listesinin çapası: kategori bağlantıları listeye iner. */
export const PRODUCTS_ANCHOR = "urunler";

/** Kategori bağlantısı vitrini o kategoriyle süzer ve ürün listesine iner. */
export function category_href(value: string) {
  return `/?${new URLSearchParams({ category: value })}#${PRODUCTS_ANCHOR}`;
}
