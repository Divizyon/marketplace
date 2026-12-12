/**
 * Seçkideki ürünlerin sırası (T-065 · AC-4.1.2-03, -04, -05). Saf fonksiyonlar: ekran durumu
 * bunlarla değişir, veritabanı da aynı kuralı uygular (divizyon-veri #220 · docs/marketplace/secki.md):
 * - aynı ürün bir seçkide bir kez (birincil anahtar `(selection_id, product_id)`);
 * - eklenen ürün listenin sonuna yerleşir;
 * - `position` 1'den başlar ve boşluksuzdur; çıkarma ve taşımada yeniden numaralanır;
 * - ürün çıkarılınca notu da gider (satır silinir).
 * Yeniden sıralama `reorder_selection_products`'a seçkideki ürünlerin tamamıyla gider (`toOrderedProductIds`).
 */
import type { SelectionCandidate, SelectionProductItem } from "./types";

/** Sırayı 1'den başlayarak boşluksuz yeniden yazar. */
function renumber(items: readonly SelectionProductItem[]): SelectionProductItem[] {
  return items.map((item, index) =>
    item.position === index + 1 ? item : { ...item, position: index + 1 },
  );
}

export function isProductAdded(items: readonly SelectionProductItem[], productId: string): boolean {
  return items.some((item) => item.product.id === productId);
}

/** Ürünü listenin sonuna ekler; zaten ekliyse listeyi olduğu gibi döner (AC-4.1.2-03). */
export function addProduct(
  items: readonly SelectionProductItem[],
  product: SelectionCandidate,
): SelectionProductItem[] {
  if (isProductAdded(items, product.id)) return [...items];
  return renumber([...items, { product, position: items.length + 1, note: null }]);
}

/** Ürünü ve notunu çıkarır, kalanları yeniden numaralar (AC-4.1.2-05). */
export function removeProduct(
  items: readonly SelectionProductItem[],
  productId: string,
): SelectionProductItem[] {
  return renumber(items.filter((item) => item.product.id !== productId));
}

/**
 * `from` sırasındaki ürünü `to` sırasına taşır (0 tabanlı dizin; sürükle-bırak ve yukarı/aşağı).
 * Geçersiz dizinde ya da yer değişmiyorsa liste aynı kalır (AC-4.1.2-04).
 */
export function moveProduct(
  items: readonly SelectionProductItem[],
  from: number,
  to: number,
): SelectionProductItem[] {
  const inRange = (index: number) => Number.isInteger(index) && index >= 0 && index < items.length;
  if (!inRange(from) || !inRange(to) || from === to) return [...items];
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return renumber(next);
}

/** Notu yazar; `null` notu siler. Not doğrulaması schemas.ts · validateNote'tadır. */
export function setProductNote(
  items: readonly SelectionProductItem[],
  productId: string,
  note: string | null,
): SelectionProductItem[] {
  return items.map((item) => (item.product.id === productId ? { ...item, note } : item));
}

/** `reorder_selection_products(p_product_ids)` için ürün kimlikleri, sırayla. */
export function toOrderedProductIds(items: readonly SelectionProductItem[]): string[] {
  return [...items].sort((a, b) => a.position - b.position).map((item) => item.product.id);
}
