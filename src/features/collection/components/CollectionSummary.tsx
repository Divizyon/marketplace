import badge from "@/shared/ui/badge.module.css";
import styles from "./CollectionSummary.module.css";

/** Etiketi çözülmüş dağılım satırı (sözlükteki Türkçe ad ve ürün sayısı), gösterim sırasıyla. */
export type SummaryCount = { label: string; count: number };

export type CollectionSummaryData = {
  product_count: number;
  maturities: readonly SummaryCount[];
  categories: readonly SummaryCount[];
  technologies: readonly SummaryCount[];
};

const number = new Intl.NumberFormat("tr-TR");

/**
 * Sprint ve Dönem koleksiyonunun özet şeridi (T-132 · US-8.2.4): ürün sayısı, olgunluk ve kategori
 * dağılımı, en çok kullanılan teknolojiler. Veriyi okumaz, gösterir; ürün yoksa çizilmez.
 */
export function CollectionSummary({ summary }: { summary: CollectionSummaryData }) {
  if (summary.product_count === 0) return null;
  return (
    <section aria-label="Koleksiyon özeti">
      <dl className={styles.summary}>
        <div className={styles.group}>
          <dt>Ürün sayısı</dt>
          <dd className={styles.total}>{number.format(summary.product_count)}</dd>
        </div>
        <Distribution title="Olgunluk" rows={summary.maturities} />
        <Distribution title="Kategori" rows={summary.categories} />
        <Distribution title="En çok kullanılan teknolojiler" rows={summary.technologies} />
      </dl>
    </section>
  );
}

function Distribution({ title, rows }: { title: string; rows: readonly SummaryCount[] }) {
  if (rows.length === 0) return null;
  return (
    <div className={styles.group}>
      <dt>{title}</dt>
      <dd>
        <ul className={badge.badges}>
          {rows.map((row) => (
            <li key={row.label} className={badge.badge}>
              {row.label}: {number.format(row.count)}
            </li>
          ))}
        </ul>
      </dd>
    </div>
  );
}
