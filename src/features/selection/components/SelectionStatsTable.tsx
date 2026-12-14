"use client";

import { useState } from "react";
import { ChevronDownIcon } from "@/shared/ui/icons";
import layout from "@/shared/ui/layout.module.css";
import table from "@/shared/ui/table.module.css";
import type { AccessStatsRow } from "../stats";
import {
  DEFAULT_STATS_SORT,
  next_sort,
  sort_access_rows,
  type StatsSort,
  type StatsSortKey,
} from "../stats-sort";
import styles from "./SelectionStats.module.css";

const number = new Intl.NumberFormat("tr-TR");

const COLUMNS: readonly { key: StatsSortKey; label: string }[] = [
  { key: "qr", label: "QR" },
  { key: "short_link", label: "Kısa bağlantı" },
  { key: "selection_page", label: "Seçki sayfası" },
  { key: "total", label: "Toplam" },
  { key: "before_event", label: "Etkinlik öncesi" },
  { key: "event_day", label: "Etkinlik günü" },
  { key: "after_event", label: "Etkinlik sonrası" },
];

/**
 * Erişim istatistikleri tablosu (US-4.3.3). Sayı sütunlarının başlığına tıklayınca ürünler o sütuna
 * göre azalan/artan sıralanır (AC-4.3.3-01); seçki sayfası satırı hep en üstte kalır.
 * "Etkinlik öncesi" sütunu yalnızca `show_before` ise görünür.
 */
export function SelectionStatsTable({
  rows,
  show_before,
}: {
  rows: readonly AccessStatsRow[];
  show_before: boolean;
}) {
  const [sort, set_sort] = useState<StatsSort>(DEFAULT_STATS_SORT);
  const columns = COLUMNS.filter((c) => show_before || c.key !== "before_event");

  return (
    <div className={table.wrap}>
      <table className={table.table}>
        <thead>
          <tr>
            <th scope="col">Ürün</th>
            {columns.map(({ key, label }) => {
              const active = sort.key === key;
              return (
                <th
                  key={key}
                  scope="col"
                  className={styles.num}
                  aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                >
                  <button
                    type="button"
                    className={styles.sort}
                    onClick={() => set_sort(next_sort(sort, key))}
                  >
                    {label}
                    <ChevronDownIcon
                      size={14}
                      className={styles.arrow}
                      data-state={active ? sort.dir : "off"}
                    />
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sort_access_rows(rows, sort).map((row) => (
            <tr key={row.product_id ?? "selection-page"}>
              <th scope="row" className={row.product_id ? undefined : layout.muted}>
                {row.name}
              </th>
              {columns.map(({ key }) => (
                <td key={key} className={styles.num}>
                  {number.format(row[key])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
