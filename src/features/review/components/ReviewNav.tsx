"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, use, useLayoutEffect, useRef } from "react";
import type { review_counts } from "../review_counts";
import badge from "@/shared/ui/badge.module.css";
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
  if (count === null || count <= 0) return null;
  return (
    <>
      <span className={`${badge.count} ${styles.count}`} aria-hidden>
        {count}
      </span>{" "}
      <span className="visually_hidden">{`(${count} ${unit})`}</span>
    </>
  );
}

export function ReviewNav({ counts = {} }: { counts?: Counts }) {
  // Sunucu testinde yol bilinmeyebilir; kuyruk varsayılır.
  const current = currentHref(usePathname() ?? "/review");
  const nav_ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const nav = nav_ref.current;
    if (!nav) return;
    const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
    function update_edges() {
      if (!nav) return;
      nav.toggleAttribute("data-left", nav.scrollLeft > 1);
      nav.toggleAttribute("data-right", nav.scrollWidth - nav.clientWidth - nav.scrollLeft > 1);
    }
    function reveal_active() {
      if (!nav || !active) return;
      // Yalnız şeridi kaydır, sayfanın dikey konumunu koru.
      const bounds = nav.getBoundingClientRect();
      const tab = active.getBoundingClientRect();
      const inset = parseFloat(getComputedStyle(nav).paddingLeft) || 0;
      if (tab.left < bounds.left + inset) nav.scrollLeft += tab.left - bounds.left - inset;
      else if (tab.right > bounds.right - inset) nav.scrollLeft += tab.right - bounds.right + inset;
      update_edges();
    }
    reveal_active();
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(reveal_active) : null;
    observer?.observe(nav);
    if (nav.firstElementChild) observer?.observe(nav.firstElementChild);
    nav.addEventListener("scroll", update_edges);
    return () => {
      observer?.disconnect();
      nav.removeEventListener("scroll", update_edges);
    };
  }, [current]);
  return (
    <nav ref={nav_ref} aria-label="İnceleme paneli" className={styles.nav}>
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
