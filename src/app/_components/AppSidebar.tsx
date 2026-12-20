import Link from "next/link";
import { Suspense } from "react";
import { UserMenu } from "@/features/auth/components/UserMenu";
import { hasPublicProfile } from "@/features/participant-profile/queries";
import { SiteSearch, SiteSearchFallback } from "@/features/showcase/components/SiteSearch";
import { SidebarNav, SidebarNavFallback } from "@/shared/ui/SidebarNav";
import { ThemeCycle } from "@/shared/ui/ThemeSwitcher";
import { AddProductLink } from "./AddProductLink";
import styles from "./AppSidebar.module.css";
import { HideOnScroll } from "./HideOnScroll";
import { isSignedIn } from "./session";
import { SidebarToggle } from "./SidebarToggle";

/**
 * Solda Divizyon logosu, yanında "Marketplace" yazısı: her ikisinin de iki sürümünden tema uygun
 * olanı görünür. Her sayfada sol üstte sabit durur (DESIGN.md · Kabuk).
 */
export function BrandLockup() {
  return (
    <Link
      href="/"
      aria-label="Divizyon Marketplace ana sayfa"
      className={styles.lockup}
      draggable={false}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/divizyon-light.png"
        alt=""
        width={32}
        height={32}
        draggable={false}
        className={`${styles.mark} ${styles.brand_light}`}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/divizyon-dark.png"
        alt=""
        width={32}
        height={32}
        draggable={false}
        className={`${styles.mark} ${styles.brand_dark}`}
      />
      <span className={styles.brand} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/marketplace-light.svg"
          alt=""
          width={112}
          height={18}
          draggable={false}
          className={styles.brand_light}
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/marketplace-dark.svg"
          alt=""
          width={112}
          height={18}
          draggable={false}
          className={styles.brand_dark}
        />
      </span>
    </Link>
  );
}

/**
 * Ana bağlantılar; Kaydettiklerin ve Son baktıkların yalnız oturumla (T-153). <Suspense> içinde
 * kullanılır.
 */
export async function SidebarNavForSession() {
  return <SidebarNav signedIn={await isSignedIn()} />;
}

/**
 * Masaüstü kenar çubuğu (DESIGN.md · Kenar çubuğu): marka, arama, ana bağlantılar (Kaydettiklerin
 * ve Son baktıkların yalnız oturumla); en üstte ana eylem ("Ürün ekle" ya da "Giriş yap"); en altta tek düğmeli tema seçici ve hesap yan yana. Mobilde yalnız marka ve arama kalır (üst çubuk); gezinme alttaki
 * sekme çubuğundadır; üst çubuk aşağı kaydırınca gizlenir, yukarı kaydırınca geri gelir (`HideOnScroll`).
 * Oturum, adres ve veri okuyan parçalar kendi <Suspense> sınırındadır.
 */
export function AppSidebar() {
  return (
    <aside className={styles.sidebar}>
      <HideOnScroll />
      <div className={styles.top}>
        <BrandLockup />
        <div className={styles.controls}>
          <div className={styles.search_wrap}>
            <Suspense fallback={<SiteSearchFallback />}>
              <SiteSearch />
            </Suspense>
          </div>
          <SidebarToggle />
        </div>
        <div className={styles.cta}>
          <Suspense fallback={null}>
            <AddProductLink />
          </Suspense>
        </div>
      </div>
      <nav id="app-sidebar-nav" aria-label="Ana menü" className={styles.nav}>
        <Suspense fallback={<SidebarNavFallback />}>
          <SidebarNavForSession />
        </Suspense>
      </nav>
      <div className={styles.bottom}>
        <div className={styles.account}>
          <ThemeCycle />
          <Suspense fallback={<div className={styles.account_skeleton} aria-hidden />}>
            <UserMenu hasPublicProfile={hasPublicProfile} />
          </Suspense>
        </div>
      </div>
    </aside>
  );
}
