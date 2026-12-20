import { LogIn } from "lucide-react";
import Link from "next/link";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { canViewProgramPanel } from "@/lib/auth/permissions";
import { getSessionUser } from "@/lib/auth/session";
import { buttonClass } from "@/shared/ui/Button";
import { ThemeCycle } from "@/shared/ui/ThemeSwitcher";
import { WELCOME_COOKIE } from "../account";
import { getAccountName } from "../queries";
import { AccountLinks, ProfileMenu } from "./ProfileMenu";
import styles from "./ProfileMenu.module.css";

/**
 * Hesap bölümü: oturum yoksa "Giriş yap", varsa hesap menüsü. `variant="sidebar"` kenar çubuğunun
 * altındaki açılır menüdür; `variant="sheet"` mobil "Hesap" sayfasının içeriğidir.
 * Oturum okuduğu için <Suspense> içinde kullanılır.
 */
export async function UserMenu({ variant = "sidebar" }: { variant?: "sidebar" | "sheet" }) {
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
      <div className={styles.guest}>
        <Link
          href="/login"
          aria-label="Giriş yap"
          className={buttonClass({
            variant: "secondary",
            full: true,
            className: styles.guest_link,
          })}
        >
          <LogIn size={18} strokeWidth={2} aria-hidden className={styles.guest_icon} />
          <span className={styles.guest_label}>Giriş yap</span>
        </Link>
      </div>
    );
  }

  const [showProgramPanel, name, jar] = await Promise.all([
    canViewProgramPanel(),
    getAccountName(user.id),
    cookies(),
  ]);
  const account = {
    email: user.email ?? "",
    name,
    welcome: jar.has(WELCOME_COOKIE),
    showProgramPanel,
  };
  return variant === "sheet" ? (
    <div className={styles.sheet}>
      <AccountLinks {...account} />
    </div>
  ) : (
    <ProfileMenu {...account} />
  );
}
