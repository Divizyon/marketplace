"use client";

import Link from "next/link";
import { buttonClass } from "@/shared/ui/Button";
import { ChevronDownIcon } from "@/shared/ui/icons";
import { ThemeSwitcher } from "@/shared/ui/ThemeSwitcher";
import { useDisclosure } from "@/shared/ui/useDisclosure";
import { signOut } from "../actions";
import styles from "./ProfileMenu.module.css";

type Props = { email: string; showProgramPanel: boolean };

/**
 * "Profilim" menüsü (DESIGN.md · Profilim menüsü): oturum açmış kullanıcının bağlantıları, tema
 * seçici ve çıkış. Açılır panel davranışı `useDisclosure`'dan gelir.
 */
export function ProfileMenu({ email, showProgramPanel }: Props) {
  const { close, rootRef, buttonProps, panelProps } = useDisclosure();

  return (
    <div ref={rootRef} className={styles.root}>
      <button {...buttonProps} className={buttonClass({ variant: "secondary", compact: true })}>
        Profilim
        <ChevronDownIcon size={16} />
      </button>
      <div {...panelProps} className={styles.panel}>
        <p className={styles.email}>{email}</p>
        <nav aria-label="Profilim" className={styles.links}>
          <Link href="/products" className={styles.link} onClick={() => close()}>
            Ürünlerim
          </Link>
          <Link href="/profile/settings" className={styles.link} onClick={() => close()}>
            Profil ayarları
          </Link>
          {showProgramPanel ? (
            <Link href="/review" className={styles.link} onClick={() => close()}>
              İnceleme paneli
            </Link>
          ) : null}
        </nav>
        <div className={styles.section}>
          <span className={styles.label}>Tema</span>
          <ThemeSwitcher />
        </div>
        <form action={signOut} className={styles.section}>
          <button type="submit" className={buttonClass({ variant: "secondary", full: true })}>
            Çıkış yap
          </button>
        </form>
      </div>
    </div>
  );
}
