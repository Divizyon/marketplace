import badge from "@/shared/ui/badge.module.css";
import layout from "@/shared/ui/layout.module.css";
import type { TeamSummaryData } from "../types";
import styles from "./TeamSummary.module.css";

/** Ürün özeti (AC-7.3.3-02): toplam ürün, olgunluk dağılımı, en çok kullanılan 5 teknoloji. */
export function TeamSummary({
  product_count,
  summary,
}: {
  product_count: number;
  summary: TeamSummaryData;
}) {
  return (
    <section aria-labelledby="team-summary-title" className={layout.stack}>
      <h2 id="team-summary-title" className="visually_hidden">
        Özet
      </h2>
      <dl className={styles.summary}>
        <div>
          <dt>Toplam ürün</dt>
          <dd className={styles.total}>{product_count}</dd>
        </div>
        {summary.maturity.length > 0 ? (
          <div>
            <dt>Olgunluk</dt>
            <dd>
              <Counts items={summary.maturity} />
            </dd>
          </div>
        ) : null}
        {summary.technologies.length > 0 ? (
          <div>
            <dt>En çok kullanılan teknolojiler</dt>
            <dd>
              <Counts items={summary.technologies} />
            </dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}

function Counts({ items }: { items: readonly { code: string; label: string; count: number }[] }) {
  return (
    <ul className={badge.badges}>
      {items.map(({ code, label, count }) => (
        <li key={code} className={badge.badge}>
          {`${label}: ${count}`}
        </li>
      ))}
    </ul>
  );
}
