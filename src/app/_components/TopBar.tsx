import { Suspense } from "react";
import { UserMenu } from "@/features/auth/components/UserMenu";
import { hasPublicProfile } from "@/features/participant-profile/queries";
import { SiteSearch, SiteSearchFallback } from "@/features/showcase/components/SiteSearch";
import { AddProductLink } from "./AddProductLink";
import styles from "./TopBar.module.css";

/**
 * Masaüstü üst çubuğu (içerik sütununun tepesi): solda arama, sağda hesap (ziyaretçide "Giriş yap",
 * katılımcıda hesap menüsünün solunda "Ürün ekle").
 * Mobilde arama üst çubukta, hesap ise Hesap sekmesindedir.
 */
export function TopBar() {
  return (
    <header className={styles.bar}>
      <div className={styles.inner}>
        <div className={styles.search}>
          <Suspense fallback={<SiteSearchFallback />}>
            <SiteSearch />
          </Suspense>
        </div>
        <div className={styles.account}>
          <Suspense fallback={null}>
            <AddProductLink className={styles.add_product} />
            <UserMenu hasPublicProfile={hasPublicProfile} />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
