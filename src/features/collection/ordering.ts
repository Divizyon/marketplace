/**
 * Tema koleksiyonunda sıra (AC-8.1.1-02). Saf fonksiyonlar.
 *
 * `collection_products.position` aralıklı verilir (1024, 2048, …): bir ürünü taşımak çoğunlukla tek
 * satırlık bir güncellemedir, komşular değişmez. Ziyaretçiye giden sıra numarasını görünüm
 * (`public_collection_products`) boşluksuz hesaplar; buradaki değer yalnızca sıralama içindir.
 */
export const POSITION_STEP = 1024;

export type PositionedProduct = { product_id: string; position: number };

/** Sona eklenen ürünün sırası. */
export function next_position(rows: readonly PositionedProduct[]): number {
  return Math.max(0, ...rows.map((row) => row.position)) + POSITION_STEP;
}

/**
 * Ürünü `before_id`'nin önüne (`null` ise sona) taşıyan güncellemeler, uygulanacak sırayla.
 * Ürünlerden biri listede yoksa `null`.
 *
 * İki komşu arasında yer kalmadıysa taşınan ürün ve ondan sonrakiler en büyük değerin üstüne
 * numaralanır. Güncellemeler SONDAN BAŞA döner: her adımda diğer ürünlerin sırası korunur ve
 * benzersizlik kuralı bozulmaz; işlem yarıda kalırsa yalnızca taşıma yapılmamış olur.
 */
export function plan_move(
  rows: readonly PositionedProduct[],
  product_id: string,
  before_id: string | null,
): PositionedProduct[] | null {
  const sorted = [...rows].sort((a, b) => a.position - b.position);
  const from = sorted.findIndex((row) => row.product_id === product_id);
  if (from === -1) return null;
  if (before_id === product_id) return [];

  const rest = sorted.filter((row) => row.product_id !== product_id);
  const to = before_id === null ? rest.length : rest.findIndex((r) => r.product_id === before_id);
  if (to === -1) return null;
  if (to === from) return [];

  if (to === rest.length) return [{ product_id, position: next_position(rest) }];
  const previous = to === 0 ? 0 : rest[to - 1].position;
  const middle = Math.floor((previous + rest[to].position) / 2);
  if (middle > previous && middle < rest[to].position) return [{ product_id, position: middle }];

  const base = next_position(sorted);
  return [sorted[from], ...rest.slice(to)]
    .map((row, index) => ({
      product_id: row.product_id,
      position: base + index * POSITION_STEP,
    }))
    .reverse();
}

/** Ekrandaki listede `from` dizinindeki öğeyi `to` dizinine taşır (0 tabanlı). */
export function move_item<T>(items: readonly T[], from: number, to: number): T[] {
  const in_range = (i: number) => Number.isInteger(i) && i >= 0 && i < items.length;
  if (!in_range(from) || !in_range(to) || from === to) return [...items];
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}
