/** Sayfanın en üstünde bu kadar piksel içinde çubuk hep görünür. */
export const TOP_ZONE = 64;
/** Bu kadardan küçük kaydırma (titreme, ivme sonu) durumu değiştirmez. */
export const MIN_DELTA = 6;

/** Mobil üst çubuk: aşağı kaydırınca gizlenir, yukarı kaydırınca geri gelir. */
export function nextHidden(prevY: number, y: number, hidden: boolean): boolean {
  if (y <= TOP_ZONE) return false;
  const delta = y - prevY;
  if (delta > MIN_DELTA) return true;
  if (delta < -MIN_DELTA) return false;
  return hidden;
}
