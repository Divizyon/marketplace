import { LogIn } from "lucide-react";
import Link from "next/link";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { canViewProgramPanel } from "@/lib/auth/permissions";
import { getSessionUser } from "@/lib/auth/session";
import { participantProfilePath } from "@/shared/participant-profile/paths";
import { buttonClass } from "@/shared/ui/Button";
import { ThemeCycle } from "@/shared/ui/ThemeSwitcher";
import { WELCOME_COOKIE } from "../account";
import { getAccountName } from "../queries";
import { AccountLinks, ProfileMenu } from "./ProfileMenu";
import styles from "./ProfileMenu.module.css";

/** Kenar çubuğunun en üstündeki "Giriş yap" (ziyaretçi); daraltılmışken yalnız ikon. */
export function GuestLoginLink() {
  return (
    <Link
      href="/login"
      aria-label="Giriş yap"
      className={buttonClass({ variant: "primary", full: true, className: styles.guest_link })}
    >
      <LogIn size={18} strokeWidth={2} aria-hidden className={styles.guest_icon} />
      <span className={styles.guest_label}>Giriş yap</span>
    </Link>
  );
}

/**
 * Hesap bölümü: oturum yoksa mobil sayfada "Giriş yap" (kenar çubuğunda giriş düğmesi en üsttedir), varsa hesap menüsü. `variant="sidebar"` kenar çubuğunun
 * altındaki açılır menüdür; `variant="sheet"` mobil "Hesap" sayfasının içeriğidir.
 * Oturum okuduğu için <Suspense> içinde kullanılır.
 */
export async function UserMenu({
  variant = "sidebar",
  hasPublicProfile,
}: {
  variant?: "sidebar" | "sheet";
  /**
   * Profil sayfası açık mı (T-150). Koşul `participant-profile`'dadır; feature'lar birbirinden
   * import etmediği için app katmanı verir.
   */
  hasPublicProfile: (user_id: string) => Promise<boolean>;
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
    ) : null;
  }

  const [showProgramPanel, name, jar, profileOpen] = await Promise.all([
    canViewProgramPanel(),
    getAccountName(user.id),
    cookies(),
    hasPublicProfile(user.id),
  ]);
  const account = {
    email: user.email ?? "",
    name,
    welcome: jar.has(WELCOME_COOKIE),
    showProgramPanel,
    profileHref: profileOpen ? participantProfilePath(user.id) : null,
  };
  return variant === "sheet" ? (
    <div className={styles.sheet}>
      <AccountLinks {...account} />
    </div>
  ) : (
    <ProfileMenu {...account} />
  );
}
