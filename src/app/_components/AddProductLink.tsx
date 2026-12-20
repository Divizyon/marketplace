import { GuestLoginLink } from "@/features/auth/components/UserMenu";
import { isSignedIn } from "./session";
import { AddProductButton } from "./SidebarToggle";

/**
 * Kenar çubuğunun en üstündeki ana eylem: girişliyse "Ürün ekle" (ürün işleri öncelikli), değilse
 * "Giriş yap". Oturum okuduğu için <Suspense> içinde kullanılır; beklerken hiçbir şey çizilmez.
 */
export async function AddProductLink() {
  return (await isSignedIn()) ? <AddProductButton /> : <GuestLoginLink />;
}
