/** "Koleksiyonların gözdesi" ayrı liste değil; En çok beğenilenler sayfasının altındaki bölümdür (T-168). */
export const FAVORITES_SECTION_ID = "koleksiyonlarin-gozdesi";

/** Top liste adresi: liste ve isteğe bağlı kategori adreste durur (paylaşılabilir). */
export function chartHref(chart: string, category?: string, base = "/top") {
  const favorites = chart === "secilen";
  const params = new URLSearchParams({ chart: favorites ? "begenilen" : chart });
  if (category) params.set("category", category);
  return `${base}?${params}${favorites ? `#${FAVORITES_SECTION_ID}` : ""}`;
}
