"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./ReviewNav.module.css";

const LINKS = [
  { href: "/review", label: "İnceleme kuyruğu" },
  { href: "/review/published", label: "Yayındaki ürünler" },
  { href: "/review/missing-info", label: "Eksik bilgiler" },
  { href: "/review/selections", label: "Seçkiler" },
  { href: "/review/collections", label: "Koleksiyonlar" },
  { href: "/review/periods", label: "Dönemler" },
  { href: "/review/teams", label: "Ekipler" },
  { href: "/review/past-products", label: "Geçmiş ürünler" },
] as const;

/** En uzun eşleşen bölüm seçilidir; `/review/<id>` önizlemesi kuyruğun altındadır. */
function currentHref(pathname: string) {
  const match = LINKS.filter(
    ({ href }) => href !== "/review" && (pathname === href || pathname.startsWith(`${href}/`)),
  );
  return match.length > 0 ? match[match.length - 1].href : "/review";
}

/**
 * İnceleme paneli bölüm çubuğu (DESIGN.md · Segment kontrolü): dolgu kanal, seçili bölümün kart
 * zemini motion `layoutId` yayıyla bir sekmeden ötekine kayar. Dar ekranda yatay kayar.
 */
export function ReviewNav() {
  // Sunucu testinde yol bilinmeyebilir; kuyruk varsayılır.
  const current = currentHref(usePathname() ?? "/review");
  return (
    <nav aria-label="İnceleme paneli" className={styles.nav}>
      <ul className={styles.track}>
        {LINKS.map(({ href, label }) => {
          const active = href === current;
          return (
            <li key={href}>
              <Link
                href={href}
                className={styles.link}
                aria-current={active ? "page" : undefined}
              >
                {active ? (
                  <motion.span
                    layoutId="review-nav-current"
                    className={styles.indicator}
                    transition={{ type: "spring", bounce: 0.15, duration: 0.38 }}
                    aria-hidden
                  />
                ) : null}
                <span className={styles.label}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
