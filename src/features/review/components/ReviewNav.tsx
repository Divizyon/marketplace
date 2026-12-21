"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, use } from "react";
import type { review_counts } from "../review_counts";
import styles from "./ReviewNav.module.css";

const LINKS = [
  { href: "/review", label: "İnceleme kuyruğu", key: "queue", unit: "başvuru bekliyor" },
  { href: "/review/published", label: "Yayındaki ürünler", key: "published", unit: "ürün" },
  { href: "/review/missing-info", label: "Eksik bilgiler", key: "missing", unit: "ürün" },
  { href: "/review/selections", label: "Seçkiler", key: "selections", unit: "seçki" },
  { href: "/review/collections", label: "Koleksiyonlar", key: "collections", unit: "koleksiyon" },
  { href: "/review/periods", label: "Dönemler", key: "periods", unit: "dönem" },
  { href: "/review/teams", label: "Ekipler", key: "teams", unit: "ekip" },
  { href: "/review/past-products", label: "Geçmiş ürünler", key: "past", unit: "ürün" },
  { href: "/review/comments", label: "Yorumlar", key: "comments", unit: "yorum onay bekliyor" },
] as const;

/** En uzun eşleşen bölüm seçilidir; `/review/<id>` önizlemesi kuyruğun altındadır. */
function currentHref(pathname: string) {
  const match = LINKS.filter(
    ({ href }) => href !== "/review" && (pathname === href || pathname.startsWith(`${href}/`)),
  );
  return match.length > 0 ? match[match.length - 1].href : "/review";
}

type Counts = Partial<ReturnType<typeof review_counts>>;

function TabCount({ value, unit }: { value: Promise<number | null>; unit: string }) {
  const count = use(value);
  if (count === null) return null;
  return (
    <>
      <span className={styles.count} aria-hidden>
        {count}
      </span>{" "}
      <span className="visually_hidden">{`(${count} ${unit})`}</span>
    </>
  );
}

export function ReviewNav({ counts = {} }: { counts?: Counts }) {
  // Sunucu testinde yol bilinmeyebilir; kuyruk varsayılır.
  const current = currentHref(usePathname() ?? "/review");
  return (
    <nav aria-label="İnceleme paneli" className={styles.nav}>
      <ul className={styles.track}>
        {LINKS.map(({ href, label, key, unit }) => {
          const value = counts[key];
          const active = href === current;
          return (
            <li key={href}>
              <Link href={href} className={styles.link} aria-current={active ? "page" : undefined}>
                {active ? (
                  <motion.span
                    layoutId="review-nav-current"
                    className={styles.indicator}
                    transition={{ type: "spring", bounce: 0.15, duration: 0.38 }}
                    aria-hidden
                  />
                ) : null}
                <span className={styles.label}>{label}</span>
                {value && (
                  <Suspense fallback={null}>
                    <TabCount value={value} unit={unit} />
                  </Suspense>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
