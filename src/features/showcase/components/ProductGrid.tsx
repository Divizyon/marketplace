import { listPublishedProducts } from "../queries";
import { ProductGridView } from "./ProductGridView";

/**
 * Veri çeken sunucu bileşeni. Sayfada <Suspense> içinde kullanılır.
 * TODO: filtre/arama/sıralama URL'den (US-3.4.x).
 */
export async function ProductGrid() {
  const result = await listPublishedProducts();

  return <ProductGridView result={result} />;
}
