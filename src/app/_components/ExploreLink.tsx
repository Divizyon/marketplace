"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./SiteHeader.module.css";

/** "Keşfet" menü bağlantısı; vitrindeyken `aria-current="page"` ve kalıcı Carbon. */
export function ExploreLink() {
  const pathname = usePathname();
  return (
    <Link href="/" className={styles.nav_link} aria-current={pathname === "/" ? "page" : undefined}>
      Keşfet
    </Link>
  );
}

/** Adres okunmadan önceki görünüm (Suspense yedeği): hook kullanmaz. */
export function ExploreLinkFallback() {
  return (
    <Link href="/" className={styles.nav_link}>
      Keşfet
    </Link>
  );
}
