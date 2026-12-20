import Link from "next/link";
import { Suspense } from "react";
import { UserMenu } from "@/features/auth/components/UserMenu";
import { SiteSearch, SiteSearchFallback } from "@/features/showcase/components/SiteSearch";
import { RareText } from "@/shared/ui/RareText";
import { SidebarNav, SidebarNavFallback } from "@/shared/ui/SidebarNav";
import { ThemeCycle } from "@/shared/ui/ThemeSwitcher";
import { readUnit } from "@/shared/units/server";
import { AddProductLink } from "./AddProductLink";
import styles from "./AppSidebar.module.css";
import { HideOnScroll } from "./HideOnScroll";
import { isSignedIn } from "./session";
import { SidebarToggle } from "./SidebarToggle";

/**
 * "Marketplace" yazısı + küçük "by Divizyon": marka dosyasındaki iki sürümden tema uygun olanı
 * görünür. Vitrinin büyük başlığı köşeye uçup varana kadar gizlidir (DESIGN.md · Vitrin).
 */
export function BrandLockup() {
  return (
    <Link
      href="/"
      aria-label="Divizyon Marketplace ana sayfa"
      className={styles.lockup}
      draggable={false}
    >
      <span className={styles.brand} aria-hidden data-brand-target>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/marketplace-light.svg"
          alt=""
          width={112}
          height={18}
          decoding="sync"
          draggable={false}
          className={styles.brand_light}
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/marketplace-dark.svg"
          alt=""
          width={112}
          height={18}
          decoding="sync"
          draggable={false}
          className={styles.brand_dark}
        />
      </span>
      <span className={styles.by} aria-hidden>
        by <RareText text="Divizyon" rare="tinsinhan" p={0.001} />
      </span>
    </Link>
  );
}

/**
 * Ana bağlantılar; Kaydettiklerin ve Son baktıkların yalnız oturumla (T-153). Birimler grubunun
 * ilk çizimi çerezdeki birimle yapılır (T-145). <Suspense> içinde kullanılır.
 */
export async function SidebarNavForSession() {
  const [signedIn, unit] = await Promise.all([isSignedIn(), readUnit(null)]);
  return <SidebarNav signedIn={signedIn} unit={unit} />;
}

/**
 * Masaüstü kenar çubuğu (DESIGN.md · Kenar çubuğu): marka, arama, ana bağlantılar (Kaydettiklerin
 * ve Son baktıkların yalnız oturumla), "Ürün ekle" (yalnız oturumla); en altta tek düğmeli tema seçici ve hesap yan yana. Mobilde yalnız marka ve arama kalır (üst çubuk); gezinme alttaki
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
      </div>
      <nav id="app-sidebar-nav" aria-label="Ana menü" className={styles.nav}>
        <Suspense fallback={<SidebarNavFallback />}>
          <SidebarNavForSession />
        </Suspense>
      </nav>
      <div className={styles.bottom}>
        <Suspense fallback={null}>
          <AddProductLink />
        </Suspense>
        <div className={styles.account}>
          <ThemeCycle />
          <Suspense fallback={<div className={styles.account_skeleton} aria-hidden />}>
            <UserMenu />
          </Suspense>
        </div>
      </div>
    </aside>
  );
}
