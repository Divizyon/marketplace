"use client";

import { ChevronsUpDown, LayoutDashboard, Package, UserRoundCog } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { buttonClass } from "@/shared/ui/Button";
import { readSidebarCollapsed, subscribeSidebarCollapsed } from "@/shared/ui/sidebar";
import { ThemeCycle } from "@/shared/ui/ThemeSwitcher";
import { useDisclosure } from "@/shared/ui/useDisclosure";
import { firstNameOf, initialsOf, WELCOME_COOKIE } from "../account";
import { signOut } from "../actions";
import styles from "./ProfileMenu.module.css";

type Props = {
  email: string;
  /** `ortak.users`'taki "Ad Soyad"; okunamadıysa `null`, görünüm e-postaya düşer. */
  name: string | null;
  /** Girişten sonraki ilk sayfa: bir kez "Hoş geldin, Ad". */
  welcome: boolean;
  showProgramPanel: boolean;
};

/** Karşılama bir kez gösterilir: çerez ilk çizimden sonra silinir, sonraki yüklemede yoktur. */
function useClearWelcome(welcome: boolean) {
  useEffect(() => {
    if (welcome) document.cookie = `${WELCOME_COOKIE}=; Max-Age=0; path=/`;
  }, [welcome]);
}

function greeting(name: string | null, welcome: boolean): string {
  if (!welcome) return name ?? "Hesabım";
  const first = firstNameOf(name);
  return first ? `Hoş geldin, ${first}` : "Hoş geldin";
}

/**
 * Hesap bağlantıları, tema ve çıkış: kenar çubuğu menüsü ve mobil "Hesap" sayfası paylaşır.
 * Kenar çubuğunda tema seçici zaten açıkta durduğu için menüde gösterilmez (`theme={false}`).
 */
export function AccountLinks({
  email,
  name,
  welcome,
  showProgramPanel,
  onNavigate,
  theme = true,
}: Props & { onNavigate?: () => void; theme?: boolean }) {
  useClearWelcome(welcome);
  const title = name || welcome ? greeting(name, welcome) : null;
  return (
    <>
      <div className={styles.identity}>
        {title ? <p className={styles.identity_name}>{title}</p> : null}
        <p className={styles.email}>{email}</p>
      </div>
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
 * Kenar çubuğunun altındaki hesap düğmesi: baş harfli avatar, ad (girişten sonra bir kez
 * "Hoş geldin, Ad") ve e-posta. Menü düğmenin üstünde, düğmeden büyüyerek açılır
 * (`transform-origin` alt kenar). Açılır panel davranışı `useDisclosure`'dan gelir.
 */
export function ProfileMenu(props: Props) {
  const { email, name, welcome } = props;
  const { open, close, rootRef, buttonProps, panelProps } = useDisclosure();
  const collapsed = useSyncExternalStore(subscribeSidebarCollapsed, readSidebarCollapsed, () => false);
  useClearWelcome(welcome);
  const reduce = false as boolean;
  const triggerLabel = greeting(name, welcome);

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
            <AccountLinks {...props} welcome={false} onNavigate={() => close()} theme={false} />
          </motion.div>
        ) : null}
      </AnimatePresence>
      <button
        {...buttonProps}
        className={styles.trigger}
        aria-label={collapsed ? triggerLabel : undefined}
        title={collapsed ? triggerLabel : undefined}
      >
        <span className={styles.avatar} aria-hidden>
          {initialsOf(name, email)}
        </span>
        <span className={styles.trigger_text}>
          <span className={styles.trigger_label} data-welcome={welcome || undefined}>
            {greeting(name, welcome)}
          </span>
          <span className={styles.trigger_email}>{email}</span>
        </span>
        <ChevronsUpDown size={16} aria-hidden className={styles.trigger_icon} />
      </button>
    </div>
  );
}
