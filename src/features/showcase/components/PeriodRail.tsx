"use client";

import type { CSSProperties, Ref } from "react";
import type { FilterOption } from "../types";
import styles from "./PeriodRail.module.css";

type Props = {
  /** Göstergedeki dönemler, en yeni önce. */
  periods: readonly FilterOption[];
  /** Okunan dönem; listede yoksa ilk dönem etkin sayılır. */
  active: string | null;
  on_select: (period_id: string) => void;
  /** Okunan yer (`--at`) kaydırdıkça buraya yazılır; bileşen yeniden çizilmez. */
  list_ref?: Ref<HTMLUListElement>;
};

/**
 * Dönem göstergesi (DESIGN.md · Dönem göstergesi): listenin solundaki boşlukta, dönem başına bir
 * nokta. Okunan dönemin yerinde amber nokta durur ve yalnız onun adı görünür; dönem değişince amber
 * nokta hat üzerinde yeni yerine kayar. Dönem okundukça sıradaki durağa inen çizgi dolar. Yalnız bir üst ve bir alt döneme tıklanır. Tek dönem varken
 * çizilmez.
 */
export function PeriodRail({ periods, active, on_select, list_ref }: Props) {
  if (periods.length < 2) return null;
  const current = Math.max(
    0,
    periods.findIndex((period) => period.value === active),
  );

  return (
    <nav aria-label="Dönemler" className={styles.rail}>
      <ul
        ref={list_ref}
        className={styles.list}
        style={{ "--count": periods.length, "--index": current } as CSSProperties}
      >
        {periods.map((period, index) => (
          <li
            key={period.value}
            className={styles.item}
            data-past={index < current ? "" : undefined}
            style={{ "--i": index } as CSSProperties}
          >
            {index < periods.length - 1 ? (
              <span className={styles.line} aria-hidden="true" />
            ) : null}
            <button
              type="button"
              aria-label={period.label}
              className={styles.button}
              aria-current={index === current ? "true" : undefined}
              data-past={index < current ? "" : undefined}
              disabled={Math.abs(index - current) > 1}
              onClick={() => on_select(period.value)}
            >
              <span className={styles.dot} aria-hidden="true" />
              <span className={styles.label}>{period.label}</span>
            </button>
          </li>
        ))}
        <li className={styles.marker} aria-hidden="true" />
      </ul>
    </nav>
  );
}
