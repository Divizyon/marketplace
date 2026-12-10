import { listShowcaseCategories } from "../queries";
import { CategoryPanel } from "./CategoryPanel";

/**
 * Üst menüdeki "Kategoriler" (DESIGN.md · Kategori paneli). Kategori sözlüğünü okur; okunamazsa
 * panel yerine yalnızca vitrine giden bağlantı kalır. Veri okuduğu için layout'ta <Suspense> içinde.
 */
export async function CategoryMenu() {
  const categories = await listShowcaseCategories();
  return <CategoryPanel categories={categories.ok ? categories.data : []} />;
}
