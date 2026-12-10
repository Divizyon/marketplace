import Link from "next/link";
import { canViewProgramPanel } from "@/lib/auth/permissions";
import { getSessionUser } from "@/lib/auth/session";
import { buttonClass } from "@/shared/ui/Button";
import { ProfileMenu } from "./ProfileMenu";

/**
 * Üst menünün oturum kısmı: oturum yoksa "Giriş yap", varsa "Profilim" menüsü.
 * Oturum okuduğu için layout'ta <Suspense> içinde kullanılır.
 */
export async function UserMenu() {
  const user = await getSessionUser();

  if (!user) {
    return (
      <Link href="/login" className={buttonClass({ variant: "secondary", compact: true })}>
        Giriş yap
      </Link>
    );
  }

  const showProgramPanel = await canViewProgramPanel();
  return <ProfileMenu email={user.email ?? ""} showProgramPanel={showProgramPanel} />;
}
