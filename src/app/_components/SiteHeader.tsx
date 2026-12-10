import Link from "next/link";
import { Suspense } from "react";
import { UserMenu } from "@/features/auth/components/UserMenu";
import { CategoryMenu } from "@/features/showcase/components/CategoryMenu";
import { CategoryMenuFallback } from "@/features/showcase/components/CategoryPanel";
import { SiteSearch, SiteSearchFallback } from "@/features/showcase/components/SiteSearch";
import { buttonClass } from "@/shared/ui/Button";
import { Logo } from "@/shared/ui/Logo";
import { ExploreLink, ExploreLinkFallback } from "./ExploreLink";
import styles from "./SiteHeader.module.css";

/**
 * Üst menü (DESIGN.md · Üst menü). Masaüstü: Logo · Marketplace · Keşfet · Kategoriler · arama ·
 * Ürün ekle · Giriş yap / Profilim. Mobil: Logo · arama ikonu · Ürün ekle · Giriş yap / Profilim.
 * Oturum, adres ve veri okuyan parçalar kendi <Suspense> sınırındadır (docs/kararlar.md · B-06).
 */
export function SiteHeader() {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" aria-label="Divizyon Marketplace ana sayfa" className={styles.logo_link}>
          <Logo aria-hidden className={styles.logo} />
        </Link>
        <span className={styles.brand} aria-hidden>
          Marketplace
        </span>
        <nav aria-label="Ana menü" className={styles.nav}>
          <Suspense fallback={<ExploreLinkFallback />}>
            <ExploreLink />
          </Suspense>
          <Suspense fallback={<CategoryMenuFallback />}>
            <CategoryMenu />
          </Suspense>
        </nav>
        <Suspense fallback={<SiteSearchFallback />}>
          <SiteSearch />
        </Suspense>
        <div className={styles.actions}>
          <Link href="/products/new" className={buttonClass({ variant: "primary", compact: true })}>
            Ürün ekle
          </Link>
          <Suspense
            fallback={
              <span className={buttonClass({ variant: "secondary", compact: true })} aria-hidden>
                …
              </span>
            }
          >
            <UserMenu />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
