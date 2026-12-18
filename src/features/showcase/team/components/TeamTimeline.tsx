import layout from "@/shared/ui/layout.module.css";
import type { TeamPeriod } from "../types";
import styles from "./TeamTimeline.module.css";

/**
 * Dönemlere göre zaman çizelgesi, en yeni dönem üstte (AC-7.3.3-01). Dönemi olmayan ürünler sonda
 * "Dönem atanmamış" satırındadır; sayı toplamdan bulunur, böylece satırlar toplam ürünle tutar.
 */
export function TeamTimeline({
  periods,
  product_count,
}: {
  periods: readonly TeamPeriod[];
  product_count: number;
}) {
  const assigned = periods.reduce((sum, period) => sum + period.product_count, 0);
  const unassigned = product_count - assigned;
  if (periods.length === 0 && unassigned <= 0) return null;

  return (
    <section aria-labelledby="team-timeline-title" className={layout.stack}>
      <h2 id="team-timeline-title" className={styles.title}>
        Zaman çizelgesi
      </h2>
      <ol className={styles.timeline}>
        {periods.map(({ id, name, product_count: products, member_count }) => (
          <li key={id}>
            <strong>{name}</strong>
            <span className={`${layout.small} ${layout.muted}`}>
              {`${products} ürün · ${member_count} kişi`}
            </span>
          </li>
        ))}
        {unassigned > 0 ? (
          <li>
            <strong>Dönem atanmamış</strong>
            <span className={`${layout.small} ${layout.muted}`}>{`${unassigned} ürün`}</span>
          </li>
        ) : null}
      </ol>
    </section>
  );
}
