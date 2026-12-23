import { LogIn } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { canViewProgramPanel } from "@/lib/auth/permissions";
import { getSessionUser } from "@/lib/auth/session";
import { participantProfilePath } from "@/shared/participant-profile/paths";
import { buttonClass } from "@/shared/ui/Button";
import { ThemeCycle } from "@/shared/ui/ThemeSwitcher";
import { getAccount } from "../queries";
import { AccountLinks, ProfileMenu } from "./ProfileMenu";
import styles from "./ProfileMenu.module.css";

/** Üst çubuğun sağındaki "Giriş yap" (ziyaretçi). */
function GuestLoginLink() {
  return (
    <Link
      href="/login"
      aria-label="Giriş yap"
      className={buttonClass({ variant: "primary", className: styles.guest_link })}
    >
      <LogIn size={18} strokeWidth={2} aria-hidden />
      <span>Giriş yap</span>
    </Link>
  );
}

/**
 * Hesap bölümü: oturum yoksa "Giriş yap", varsa hesap menüsü. `variant="topbar"` masaüstü üst
 * çubuğunun sağındaki açılır menüdür; `variant="sheet"` mobil "Hesap" sayfasının içeriğidir.
 * Oturum okuduğu için <Suspense> içinde kullanılır.
 */
export async function UserMenu({
  variant = "topbar",
  hasPublicProfile,
  productsTag,
  reviewTag,
}: {
  variant?: "topbar" | "sheet";
  /**
   * Profil sayfası açık mı (T-150). Koşul `participant-profile`'dadır; feature'lar birbirinden
   * import etmediği için app katmanı verir.
   */
  hasPublicProfile: (user_id: string) => Promise<boolean>;
  /** Mobil sayfada "Ürünlerim" ve "İnceleme paneli" satırlarının etiketi; app katmanı verir (T-198). */
  productsTag?: ReactNode;
  reviewTag?: ReactNode;
}) {
  // Oturum belirteci süresi Date.now() ile kontrol edilir; istek zamanına ertele (ön üretimi bloklamasın).
  await connection();
  const user = await getSessionUser();

  if (!user) {
    return variant === "sheet" ? (
      <div className={styles.sheet}>
        <p className={styles.sheet_note}>
          Ürününü eklemek ya da düzenlemek için ekip hesabınla giriş yap.
        </p>
        <Link href="/login" className={buttonClass({ variant: "primary", full: true })}>
          Giriş yap
        </Link>
        <div className={`${styles.section} ${styles.theme_row}`}>
          <span className={styles.label}>Tema</span>
          <ThemeCycle />
        </div>
      </div>
    ) : (
      <GuestLoginLink />
    );
  }

  const [showProgramPanel, { name, photo_url }, profileOpen] = await Promise.all([
    canViewProgramPanel(),
    getAccount(user.id),
    hasPublicProfile(user.id),
  ]);
  const account = {
    email: user.email ?? "",
    name,
    user_id: user.id,
    photo_url,
    showProgramPanel,
    // Program Ekibi'nin kendi profil sayfası vardır; vitrinde ürünü olması gerekmez.
    profileHref: showProgramPanel
      ? "/profile/program"
      : profileOpen
        ? participantProfilePath(user.id)
        : null,
  };
  return variant === "sheet" ? (
    <div className={styles.sheet}>
      <AccountLinks {...account} productsTag={productsTag} reviewTag={reviewTag} />
    </div>
  ) : (
    <ProfileMenu {...account} />
  );
}
