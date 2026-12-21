import { GuestLoginLink } from "@/features/auth/components/UserMenu";
import { canViewProgramPanel } from "@/lib/auth/permissions";
import { ReviewPanelButton } from "./ReviewPanelButton";
import { isSignedIn } from "./session";
import { AddProductButton } from "./SidebarToggle";

/**
 * Üst çubuğun sağındaki ana eylem: girişliyse "Ürün ekle" (ürün işleri öncelikli), değilse
 * "Giriş yap". Program Ekibi'ne "Ürün ekle"nin solunda "İnceleme paneli" de çizilir; koşul hesap
 * menüsündekiyle aynıdır (`canViewProgramPanel`). Oturum okuduğu için <Suspense> içinde
 * kullanılır; beklerken hiçbir şey çizilmez.
 */
export async function AddProductLink() {
  if (!(await isSignedIn())) return <GuestLoginLink />;
  return (
    <>
      {(await canViewProgramPanel()) ? <ReviewPanelButton /> : null}
      <AddProductButton />
    </>
  );
}
