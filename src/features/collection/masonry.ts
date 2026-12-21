/**
 * Koleksiyonlar duvarı (masonry): kart yükseklikleri sütun genişliğinin onikide biri birimindedir.
 * Sıra sabit bir desenden gelir; ilk kart uzun durur, gerisi değişerek dalgalanır.
 */
const SPANS = [16, 12, 20, 14, 10, 18] as const;

export const spanOf = (index: number) => SPANS[index % SPANS.length];

/**
 * Her kartı sırayla en kısa sütuna koyar (eşitlikte soldaki). Sütun ve satır 1'den başlar;
 * CSS grid bunları `grid-column` / `grid-row` olarak kullanır, DOM sırası değişmez.
 */
export function placeCards(count: number, columns: number) {
  const heights = Array<number>(columns).fill(0);
  return Array.from({ length: count }, (_, index) => {
    const column = heights.indexOf(Math.min(...heights));
    const row = heights[column] + 1;
    heights[column] += spanOf(index);
    return { column: column + 1, row };
  });
}
