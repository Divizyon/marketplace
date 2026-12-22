import Link from "next/link";
import { Suspense } from "react";
import { UserMenu } from "@/features/auth/components/UserMenu";
import { hasPublicProfile } from "@/features/participant-profile/queries";
import { SiteSearch, SiteSearchFallback } from "@/features/showcase/components/SiteSearch";
import { canViewProgramPanel } from "@/lib/auth/permissions";
import { ThemeCycle } from "@/shared/ui/ThemeSwitcher";
import styles from "./AppSidebar.module.css";
import { HideOnScroll } from "./HideOnScroll";
import { isSignedIn } from "./session";
import { SidebarMenu, SidebarMenuFallback } from "./SidebarMenu";
import { SidebarToggle } from "./SidebarToggle";
import { StatsLink, StatsLinkFallback } from "./StatsLink";

/** Vitrin girişinde ayrı ayrı gelen parçalar: her biri görselin bir dilimi [baş %, son %]. */
const MARK_ROWS = [
  [0, 35],
  [35, 64],
  [64, 100],
];
const WORD_CUTS = [0, 13.7, 23.6, 31.2, 40.3, 49.3, 57.2, 67.4, 73.2, 82.4, 91, 100];

/**
 * Solda Divizyon logosu, yanında "Marketplace" yazısı: her ikisinin de iki sürümünden tema uygun
 * olanı görünür. Her sayfada sol üstte sabit durur (DESIGN.md · Kabuk).
 * Vitrin girişinde görsellerin yerine dilimleri oynar, son halleri aynıdır (DESIGN.md · Vitrin girişi).
 */
export function BrandLockup() {
  return (
    <Link
      href="/"
      aria-label="Divizyon Marketplace ana sayfa"
      className={styles.lockup}
      draggable={false}
    >
      <span className={styles.mark_box} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/divizyon-light.png"
          alt=""
          width={40}
          height={40}
          draggable={false}
          className={`${styles.mark} ${styles.brand_light}`}
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/divizyon-dark.png"
          alt=""
          width={40}
          height={40}
          draggable={false}
          className={`${styles.mark} ${styles.brand_dark}`}
        />
        {MARK_ROWS.map(([from, to], i) => (
          <i
            key={from}
            className={styles.mark_part}
            style={{ clipPath: `inset(${from}% 0 ${100 - to}%)`, animationDelay: `${i * 50}ms` }}
          />
        ))}
      </span>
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
        {WORD_CUTS.slice(1).map((to, i) => (
          <i
            key={to}
            className={styles.word_part}
            style={{
              clipPath: `inset(0 ${100 - to}% 0 ${WORD_CUTS[i]}%)`,
              animationDelay: `${70 + i * 20}ms`,
            }}
          />
        ))}
      </span>
    </Link>
  );
}

/**
 * Ana bağlantılar; Kaydettiklerin ve Son baktıkların yalnız oturumla (T-153). Program Ekibi
 * `/review` altında panel menüsünü görür (`SidebarMenu`). <Suspense> içinde kullanılır.
 */
export async function SidebarNavForSession() {
  const signed_in = await isSignedIn();
  return (
    <SidebarMenu signed_in={signed_in} program_team={signed_in && (await canViewProgramPanel())} />
  );
}

/**
 * Masaüstü kenar çubuğu (DESIGN.md · Kenar çubuğu): marka ve yanında daralt düğmesi, ana bağlantılar
 * (Kaydettiklerin ve Son baktıkların yalnız oturumla); en altta tek düğmeli tema seçici ve hesap yan yana.
 * Arama ve ana eylem ("Ürün ekle" ya da "Giriş yap") masaüstünde `TopBar`dadır. Mobilde yalnız marka, İstatistikler ve arama kalır (üst çubuk); gezinme alttaki
 * sekme çubuğundadır; üst çubuk aşağı kaydırınca gizlenir, yukarı kaydırınca geri gelir (`HideOnScroll`).
 * Oturum, adres ve veri okuyan parçalar kendi <Suspense> sınırındadır.
 */
export function AppSidebar() {
  return (
    <aside className={styles.sidebar}>
      <HideOnScroll />
      <div className={styles.top}>
        <BrandLockup />
        {/* Yalnız mobil üst çubukta; masaüstünde İstatistikler kenar çubuğunda, arama TopBar'dadır. */}
        <div className={styles.mobile_actions}>
          <Suspense fallback={<StatsLinkFallback />}>
            <StatsLink />
          </Suspense>
          <Suspense fallback={<SiteSearchFallback />}>
            <SiteSearch />
          </Suspense>
        </div>
        <SidebarToggle />
      </div>
      <nav id="app-sidebar-nav" aria-label="Ana menü" className={styles.nav}>
        <Suspense
          fallback={
            <Suspense fallback={null}>
              <SidebarMenuFallback />
            </Suspense>
          }
        >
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
