/** Top liste adresi: liste ve isteğe bağlı kategori adreste durur (paylaşılabilir). */
export function chartHref(chart: string, category?: string, base = "/top") {
  const params = new URLSearchParams({ chart });
  if (category) params.set("category", category);
  return `${base}?${params}`;
}
