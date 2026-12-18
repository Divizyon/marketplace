"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { chartHref } from "../top-chart-href";
import styles from "./TopChart.module.css";

type Option = { key: string; label: string; short: string };

/**
 * Top listelerin üst satırı: liste seçimi (segment, bağlantı) ve kategori süzgeci. Seçili segmentin
 * zemini segmentten segmente yayla kayar. Süzgeç betik yoksa "Uygula" düğmesiyle çalışır.
 */
export function TopChartControls({
  charts,
  chart,
  categories,
  category,
  base = "/top",
}: {
  /** Önizleme sayfası kendi adresini verir. */
  base?: string;
  charts: readonly Option[];
  chart: string;
  categories: readonly { value: string; label: string }[];
  category?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className={styles.controls} data-pending={pending ? "" : undefined}>
      <nav aria-label="Listeler" className={styles.segments}>
        {charts.map((option) => {
          const current = option.key === chart;
          return (
            <Link
              key={option.key}
              href={chartHref(option.key, category, base)}
              className={styles.segment}
              aria-current={current ? "page" : undefined}
              scroll={false}
            >
              {current ? (
                <motion.span
                  layoutId="top-chart-segment"
                  className={styles.segment_bg}
                  transition={{ type: "spring", bounce: 0.15, duration: 0.4 }}
                  aria-hidden
                />
              ) : null}
              <span className={styles.segment_label}>{option.label}</span>
              <span className={styles.segment_short}>{option.short}</span>
            </Link>
          );
        })}
      </nav>
      <form action={base} method="get" className={styles.filter}>
        <input type="hidden" name="chart" value={chart} />
        <label htmlFor="top-category" className="visually_hidden">
          Kategori
        </label>
        <select
          id="top-category"
          name="category"
          defaultValue={category ?? ""}
          className={styles.select}
          onChange={(event) =>
            start(() =>
              router.push(chartHref(chart, event.target.value || undefined, base), {
                scroll: false,
              }),
            )
          }
        >
          <option value="">Tüm kategoriler</option>
          {categories.map((c) => (
            <option key={c.value} value={c.label}>
              {c.label}
            </option>
          ))}
        </select>
        <noscript>
          <button type="submit" className={styles.apply}>
            Uygula
          </button>
        </noscript>
      </form>
    </div>
  );
}
