import { Suspense } from "react";
import { SiteSearch, SiteSearchFallback } from "@/features/showcase/components/SiteSearch";
import { AddProductLink } from "./AddProductLink";
import styles from "./TopBar.module.css";

/**
 * Masaüstü üst çubuğu (içerik sütununun tepesi): solda arama, sağda ana eylem ("Giriş yap" ya da
 * "Ürün ekle"; Program Ekibi'nde boş). Mobilde yoktur; arama ve giriş orada üst çubuk ile Hesap sekmesindedir.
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
        <div className={styles.cta}>
          <Suspense fallback={null}>
            <AddProductLink />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
