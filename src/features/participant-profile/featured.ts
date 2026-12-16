import type { FeaturedProductsData } from "./types";

/**
 * Öne çıkarılabilecek ürünler ve mevcut seçim (T-111 · AC-7.1.1-03). Yalnız Yayında ve adı
 * gizlenmemiş ürünler seçilebilir; gizlenen ürün profilde zaten görünmez. Seçim `position` sırasıyla;
 * artık seçilemeyen (arşivlenen, gizlenen) ürün seçimde gösterilmez.
 */
export function buildFeaturedProducts(
  public_products: readonly { id: string; name: string; status: string }[],
  hidden: ReadonlySet<string>,
  featured: readonly { product_id: string; position: number }[],
): FeaturedProductsData {
  const options = public_products
    .filter((p) => p.status === "published" && !hidden.has(p.id))
    .map((p) => ({ product_id: p.id, name: p.name }))
    .sort((a, b) => a.name.localeCompare(b.name, "tr-TR"));
  const eligible = new Set(options.map((o) => o.product_id));
  const selected = [...featured]
    .sort((a, b) => a.position - b.position)
    .map((f) => f.product_id)
    .filter((id) => eligible.has(id));
  return { options, selected };
}
