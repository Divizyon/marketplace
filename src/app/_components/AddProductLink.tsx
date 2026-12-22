import { GuestLoginLink } from "@/features/auth/components/UserMenu";
import { canViewProgramPanel } from "@/lib/auth/permissions";
import { isSignedIn } from "./session";
import { AddProductButton } from "./SidebarToggle";

/**
 * Üst çubuğun sağındaki ana eylem: girişliyse "Ürün ekle", değilse "Giriş yap". Program Ekibi ürün
 * eklemediği için ona hiçbir şey çizilmez; panele geçiş kenar çubuğundadır (`PanelSwitchLink`).
 * Oturum okuduğu için <Suspense> içinde kullanılır; beklerken hiçbir şey çizilmez.
 */
export async function AddProductLink() {
  if (!(await isSignedIn())) return <GuestLoginLink />;
  return (await canViewProgramPanel()) ? null : <AddProductButton />;
}
