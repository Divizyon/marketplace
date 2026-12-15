/** Koleksiyonları keşfetme adresleri (T-130). Oturumsuz açılır; sunucuya özel kod içermez. */
export const DISCOVERY_PATH = "/collections";

/** Koleksiyon sayfası (T-129: `/collections/[slug]`). Adres değişirse yalnızca bu satır değişir. */
export const public_collection_href = (slug: string) =>
  `${DISCOVERY_PATH}/${encodeURIComponent(slug)}`;

/** "Tümünü gör" sayfalaması; ilk sayfanın adresi parametresizdir. */
export const discovery_page_href = (page: number) =>
  page > 1 ? `${DISCOVERY_PATH}?page=${page}` : DISCOVERY_PATH;

/** Adresteki `page`: 1'den başlar, geçersiz değer ilk sayfa sayılır. */
export function parse_discovery_page(value: string | string[] | undefined): number {
  const first = Array.isArray(value) ? value[0] : value;
  return first && /^[1-9]\d{0,5}$/.test(first) ? Number(first) : 1;
}
