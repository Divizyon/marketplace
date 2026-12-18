"use client";

import { ChevronsUpDown, LayoutDashboard, Package, UserRoundCog } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { buttonClass } from "@/shared/ui/Button";
import { ThemeCycle } from "@/shared/ui/ThemeSwitcher";
import { useDisclosure } from "@/shared/ui/useDisclosure";
import { signOut } from "../actions";
import styles from "./ProfileMenu.module.css";

type Props = { email: string; showProgramPanel: boolean };

/**
 * Hesap bağlantıları, tema ve çıkış: kenar çubuğu menüsü ve mobil "Hesap" sayfası paylaşır.
 * Kenar çubuğunda tema seçici zaten açıkta durduğu için menüde gösterilmez (`theme={false}`).
 */
export function AccountLinks({
  email,
  showProgramPanel,
  onNavigate,
  theme = true,
}: Props & { onNavigate?: () => void; theme?: boolean }) {
  return (
    <>
      <p className={styles.email}>{email}</p>
      <nav aria-label="Hesabım" className={styles.links}>
        <Link href="/products" className={styles.link} onClick={onNavigate}>
          <Package size={18} aria-hidden />
          Ürünlerim
        </Link>
        <Link href="/profile/settings" className={styles.link} onClick={onNavigate}>
          <UserRoundCog size={18} aria-hidden />
          Profil ayarları
        </Link>
        {showProgramPanel ? (
          <Link href="/review" className={styles.link} onClick={onNavigate}>
            <LayoutDashboard size={18} aria-hidden />
            İnceleme paneli
          </Link>
        ) : null}
      </nav>
      {theme ? (
        <div className={`${styles.section} ${styles.theme_row}`}>
          <span className={styles.label}>Tema</span>
          <ThemeCycle />
        </div>
      ) : null}
      <form action={signOut} className={styles.section}>
        <button type="submit" className={buttonClass({ variant: "secondary", full: true })}>
          Çıkış yap
        </button>
      </form>
    </>
  );
}

/**
 * Kenar çubuğunun altındaki hesap düğmesi. Menü düğmenin üstünde, düğmeden büyüyerek açılır
 * (`transform-origin` alt kenar). Açılır panel davranışı `useDisclosure`'dan gelir.
 */
export function ProfileMenu({ email, showProgramPanel }: Props) {
  const { open, close, rootRef, buttonProps, panelProps } = useDisclosure();
  const reduce = useReducedMotion();
  const initial = email.trim().charAt(0).toLocaleUpperCase("tr-TR") || "?";

  return (
    <div ref={rootRef} className={styles.root}>
      <AnimatePresence>
        {open ? (
          <motion.div
            id={panelProps.id}
            className={styles.panel}
            initial={{ opacity: 0, scale: reduce ? 1 : 0.96, y: reduce ? 0 : 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: reduce ? 1 : 0.98, transition: { duration: 0.12 } }}
            transition={{ type: "spring", bounce: 0, duration: 0.24 }}
          >
            <AccountLinks
              email={email}
              showProgramPanel={showProgramPanel}
              onNavigate={() => close()}
              theme={false}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
      <button {...buttonProps} className={styles.trigger}>
        <span className={styles.avatar} aria-hidden>
          {initial}
        </span>
        <span className={styles.trigger_text}>
          <span className={styles.trigger_label}>Hesabım</span>
          <span className={styles.trigger_email}>{email}</span>
        </span>
        <ChevronsUpDown size={16} aria-hidden className={styles.trigger_icon} />
      </button>
    </div>
  );
}
