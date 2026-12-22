"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import type { review_counts } from "../review_counts";
import badge from "@/shared/ui/badge.module.css";
import { read_waiting_counts } from "../count_actions";
import {
  clear_review_counts,
  read_review_counts,
  read_server_review_counts,
  set_review_count,
  subscribe_review_counts,
} from "./review_count_store";
import { currentHref, REVIEW_LINKS } from "./review_links";
import styles from "./ReviewNav.module.css";

type Counts = Partial<ReturnType<typeof review_counts>>;

function TabCount({ count, unit }: { count: number; unit: string }) {
  return (
    <>
      <span className={`${badge.count} ${styles.count}`} aria-hidden>
        {count}
      </span>{" "}
      <span className="visually_hidden">{`(${count} ${unit})`}</span>
    </>
  );
}

const NO_COUNTS: Counts = {};

/** Mobil bölüm şeridi. Masaüstünde gizlidir; bölümler kenar çubuğundadır (`ReviewSidebarNav`). */
export function ReviewNav({ counts = NO_COUNTS }: { counts?: Counts }) {
  // Sunucu testinde yol bilinmeyebilir; kuyruk varsayılır.
  const current = currentHref(usePathname() ?? "/review");
  const values = useSyncExternalStore(
    subscribe_review_counts,
    read_review_counts,
    read_server_review_counts,
  );
  const nav_ref = useRef<HTMLElement>(null);
  useEffect(() => {
    let active = true;
    for (const { key } of REVIEW_LINKS) {
      counts[key]?.then((value) => {
        if (active) set_review_count(key, value);
      });
    }
    return () => {
      active = false;
    };
  }, [counts]);
  useEffect(() => clear_review_counts, []);

  // Bekleyen işler başkalarının başvurusuyla da değişir: bölüm değişince yalnız o ikisi yenilenir.
  const last_section = useRef(current);
  useEffect(() => {
    if (last_section.current === current) return;
    last_section.current = current;
    let active = true;
    read_waiting_counts().then(
      (fresh) => {
        if (!active || !fresh) return;
        // Okunamayan sayı (`null`) ekrandakini silmesin.
        if (fresh.queue !== null) set_review_count("queue", fresh.queue);
        if (fresh.comments !== null) set_review_count("comments", fresh.comments);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [current]);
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
        {REVIEW_LINKS.map(({ href, label, key, unit }) => {
          const count = values[key] ?? 0;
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
                {count > 0 ? <TabCount count={count} unit={unit} /> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
