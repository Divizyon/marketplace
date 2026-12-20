import { isSignedIn } from "./session";
import { AddProductButton } from "./SidebarToggle";

/**
 * Kenar çubuğundaki "Ürün ekle": yalnız giriş yapmış kişiye görünür (ziyaretçi Atölye'ye
 * giremez). Oturum okuduğu için <Suspense> içinde kullanılır; beklerken hiçbir şey çizilmez.
 */
export async function AddProductLink() {
  if (!(await isSignedIn())) return null;
  return <AddProductButton />;
}
