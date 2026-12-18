import Link from "next/link";
import layout from "@/shared/ui/layout.module.css";
import segmented from "@/shared/ui/segmented.module.css";
import table from "@/shared/ui/table.module.css";
import {
  has_stats,
  STATS_RANGE_PARAM,
  STATS_RANGES,
  visit_rows,
  type CollectionStats,
  type StatsRange,
} from "../stats";
import styles from "./CollectionStatsView.module.css";

const number = new Intl.NumberFormat("tr-TR");

/** Ekranda gösterilen ürün sayısı; CSV hepsini içerir. */
export const TOP_PRODUCT_LIMIT = 10;

type Props = {
  stats: CollectionStats;
  range: StatsRange;
  /** Koleksiyonun düzenleme sayfası; aralık `?range=` ile bu adreste tutulur. */
  path: string;
  csv_href: string;
};

/** Program Ekibi'nin koleksiyon istatistikleri (T-132 · US-8.2.4). Veriyi okumaz, gösterir. */
export function CollectionStatsView({ stats, range, path, csv_href }: Props) {
  const products = stats.products.slice(0, TOP_PRODUCT_LIMIT);
  return (
    <section aria-labelledby="collection-stats-title" className={layout.stack}>
      <h2 id="collection-stats-title">İstatistikler</h2>
      <div className={styles.toolbar}>
        <nav aria-label="Zaman aralığı" className={segmented.segmented}>
          {STATS_RANGES.map(({ value, label }) => (
            <Link
              key={value}
              href={`${path}?${STATS_RANGE_PARAM}=${value}`}
              scroll={false}
              className={`${segmented.option} ${styles.range}`}
              aria-current={value === range.value ? "true" : undefined}
            >
              {label}
            </Link>
          ))}
        </nav>
        {has_stats(stats) ? (
          <a className={styles.download} href={csv_href} download>
            CSV indir
          </a>
        ) : null}
      </div>
      {has_stats(stats) ? (
        <>
          <CountTable
            caption="Ziyaretler"
            label="Kaynak"
            count_label="Ziyaret"
            rows={visit_rows(stats).map((row) => ({ key: row.label, ...row }))}
          />
          {products.length > 0 ? (
            <CountTable
              caption={
                stats.products.length > products.length
                  ? `En çok açılan ${TOP_PRODUCT_LIMIT} ürün. Tamamı CSV dosyasındadır.`
                  : "En çok açılan ürünler"
              }
              label="Ürün"
              count_label="Açılış"
              rows={products.map((row) => ({
                key: row.product_id,
                label: row.name,
                count: row.opens,
              }))}
            />
          ) : (
            <p className={layout.muted}>Bu aralıkta koleksiyondan açılan ürün yok.</p>
          )}
        </>
      ) : (
        <p className={layout.muted}>
          {range.days === null
            ? "Koleksiyon henüz ziyaret edilmedi."
            : "Bu aralıkta ziyaret yok. Daha geniş bir aralık seç."}
        </p>
      )}
    </section>
  );
}

function CountTable({
  caption,
  label,
  count_label,
  rows,
}: {
  caption: string;
  label: string;
  count_label: string;
  rows: readonly { key: string; label: string; count: number }[];
}) {
  return (
    <div className={table.wrap}>
      <table className={table.table}>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{label}</th>
            <th scope="col" className={styles.num}>
              {count_label}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row">{row.label}</th>
              <td className={styles.num}>{number.format(row.count)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
