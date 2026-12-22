"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { groupByUnit } from "@/shared/units/units";
import { chartHref } from "../top-chart-href";
import { CategoryPicker } from "./CategoryPicker";
import styles from "./TopChart.module.css";

type Option = { key: string; label: string };

/**
 * Top listelerin üst satırı: Trendler sekmeleri (segment, bağlantı) ve kategori süzgeci. Seçili segmentin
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
  /** Sekmeler; boşsa yalnız kategori süzgeci çizilir. */
  charts: readonly Option[];
  chart: string;
  /** Kategori kodları; birimliyse birim başlıklarıyla gruplanır (T-145). */
  categories: readonly { value: string; label: string; unit?: string | null }[];
  category?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className={styles.controls} data-pending={pending ? "" : undefined}>
      {charts.length > 0 ? (
        <nav aria-label="Trendler" className={styles.segments}>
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
              </Link>
            );
          })}
        </nav>
      ) : null}
      <form action={base} method="get" className={styles.filter}>
        <input type="hidden" name="chart" value={chart} />
        <CategoryPicker
          categories={categories}
          value={category ?? ""}
          on_select={(next) =>
            start(() => router.push(chartHref(chart, next || undefined, base), { scroll: false }))
          }
        />
        {/* Betik yoksa seçici çalışmaz: yerel liste ve "Uygula" düğmesi devreye girer. */}
        <noscript>
          <style>{"[data-category-picker]{display:none}"}</style>
          <label htmlFor="top-category" className="visually_hidden">
            Kategori
          </label>
          <select
            id="top-category"
            name="category"
            defaultValue={category ?? ""}
            className={styles.select}
          >
            <option value="">Tüm kategoriler</option>
            {groupByUnit(categories.map((c) => ({ ...c, unit: c.unit ?? null }))).map((group) => {
              const options = group.items.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ));
              return group.label ? (
                <optgroup key={group.label} label={group.label}>
                  {options}
                </optgroup>
              ) : (
                options
              );
            })}
          </select>
          <button type="submit" className={styles.apply}>
            Uygula
          </button>
        </noscript>
      </form>
    </div>
  );
}
