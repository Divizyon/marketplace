"use client";

import { MotionConfig, motion } from "motion/react";
import { useSearchParams } from "next/navigation";
import { useRef, type MouseEvent, type ReactNode } from "react";
import type { UnitCode } from "@/shared/units/units";
import { TAB_PARAM, openingTab } from "../category-tab";
import styles from "./CategoryUnits.module.css";

/**
 * Kategoriler sayfasının birim sekmeleri (DESIGN.md · Kategoriler). Bütün bölümler sunucuda çizilir,
 * yalnız seçili olan görünür. Seçim adresten okunur; `birim` çerezine yazılmaz, Vitrin ve Top süzülmez.
 */
export function CategoryUnits({
  unit,
  groups,
  rest,
}: {
  /** Sunucunun okuduğu birim; adreste `sekme` yoksa açılış sekmesidir. */
  unit: UnitCode | null;
  groups: readonly { unit: UnitCode; label: string; content: ReactNode }[];
  /** Birimi bilinmeyen kategoriler: her sekmede sonda. */
  rest?: ReactNode;
}) {
  const params = useSearchParams();
  const bar = useRef<HTMLElement>(null);
  const panels = useRef<HTMLDivElement>(null);
  const selected = openingTab(
    params.get(TAB_PARAM),
    unit,
    groups.map((group) => group.unit),
  );

  const select = (event: MouseEvent<HTMLAnchorElement>) => {
    // Yeni sekmede açma tarayıcıya kalır.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const top = panels.current?.getBoundingClientRect().top ?? 0;
    const bottom = bar.current?.getBoundingClientRect().bottom ?? 0;
    // Kartların başı sabit çubuğun altında kaldıysa oraya dönülür (1px yuvarlama payı).
    if (top < bottom - 1) panels.current?.scrollIntoView({ block: "start", behavior: "instant" });
    window.history.replaceState(null, "", event.currentTarget.href);
  };

  return (
    <div className={styles.root}>
      <nav ref={bar} aria-label="Birimler" className={styles.bar} data-unit={selected}>
        <div className={styles.track}>
          <MotionConfig reducedMotion="user">
            {groups.map((group) => {
              const current = group.unit === selected;
              return (
                <a
                  key={group.unit}
                  href={`/categories?${TAB_PARAM}=${group.unit}`}
                  className={styles.tab}
                  aria-current={current ? "true" : undefined}
                  onClick={select}
                >
                  {current ? (
                    <motion.span
                      layoutId="category-unit"
                      className={styles.tab_bg}
                      transition={{ type: "spring", bounce: 0.15, duration: 0.4 }}
                      aria-hidden
                    />
                  ) : null}
                  <span className={styles.tab_label}>{group.label}</span>
                </a>
              );
            })}
          </MotionConfig>
        </div>
      </nav>
      <div ref={panels} className={styles.panels}>
        {groups.map((group) => (
          <section
            key={group.unit}
            aria-labelledby={`unit-${group.unit}`}
            className={styles.panel}
            hidden={group.unit !== selected}
          >
            <h2 id={`unit-${group.unit}`} className="visually_hidden">
              {group.label}
            </h2>
            {group.content}
          </section>
        ))}
        {rest ? <div className={styles.panel}>{rest}</div> : null}
      </div>
    </div>
  );
}
