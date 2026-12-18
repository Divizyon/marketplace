import type { CSSProperties } from "react";
import type { CatalogStats } from "../catalog";
import styles from "./StatsView.module.css";

const number = new Intl.NumberFormat("tr-TR");

/**
 * Açılışta sıfırdan sayan sayı. Değer sunucuda yazılıdır; sayma yalnız CSS'tedir (`@property`),
 * azaltılmış harekette doğrudan son değer görünür. Ekran okuyucu gizli metindeki sayıyı okur.
 */
function Count({ value }: { value: number }) {
  return (
    <span className={styles.number}>
      <span className="visually_hidden">{number.format(value)}</span>
      <span
        aria-hidden
        className={styles.count}
        style={{ "--to": value, "--digits": String(value).length } as CSSProperties}
      />
    </span>
  );
}

/** Grafiğin ekran okuyucu karşılığı: başlıklı tablo. */
function DataTable({
  caption,
  head,
  rows,
}: {
  caption: string;
  head: [string, string];
  rows: readonly { label: string; count: number }[];
}) {
  return (
    <table className="visually_hidden">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">{head[0]}</th>
          <th scope="col">{head[1]}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <th scope="row">{row.label}</th>
            <td>{row.count}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Aylık sütunlar: tek seri, tek amber ton; değer sütunun üstünde yazılı. */
function MonthChart({ months }: { months: CatalogStats["months"] }) {
  const max = Math.max(1, ...months.map((m) => m.count));
  return (
    <figure className={styles.months}>
      <DataTable caption="Aylara göre yayımlanan ürün" head={["Ay", "Ürün"]} rows={months} />
      <div className={styles.columns} aria-hidden>
        {months.map((month, index) => (
          <div
            key={month.key}
            className={styles.column}
            style={{ "--i": index, "--h": month.count / max } as CSSProperties}
          >
            <span className={styles.column_value}>{month.count}</span>
            <span className={styles.column_track}>
              <span className={styles.column_bar} data-zero={month.count === 0 ? "" : undefined} />
            </span>
            <span className={styles.column_label}>{month.label}</span>
          </div>
        ))}
      </div>
    </figure>
  );
}

/** Yatay çubuk listesi: ad, çubuk, sayı. */
function BarList({
  caption,
  head,
  rows,
}: {
  caption: string;
  head: [string, string];
  rows: readonly { label: string; count: number }[];
}) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <>
      <DataTable caption={caption} head={head} rows={rows} />
      <ul className={styles.bars} aria-hidden>
        {rows.map((row, index) => (
          <li
            key={row.label}
            className={styles.bar_row}
            style={{ "--i": Math.min(index, 10), "--w": row.count / max } as CSSProperties}
          >
            <span className={styles.bar_label}>{row.label}</span>
            <span className={styles.bar_track}>
              <span className={styles.bar} data-zero={row.count === 0 ? "" : undefined} />
            </span>
            <span className={styles.bar_value}>{row.count}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * İstatistikler (DESIGN.md · İstatistikler): son ayların yayın ritmi, bilgi şeridi (toplam, ekip,
 * kategori, koleksiyonlarda), kategoriye ve olgunluğa göre dağılım. Yalnız vitrindeki Yayında
 * ürünlerden hesaplanır.
 */
export function StatsView({ stats }: { stats: CatalogStats }) {
  if (stats.total === 0) {
    return (
      <div className={styles.empty} role="status">
        <strong>Vitrinde henüz yayında ürün yok</strong>
        <p>İlk ürünler yayımlandığında rakamlar burada görünür.</p>
      </div>
    );
  }

  const facts = [
    { label: "Toplam ürün", value: stats.total, sub: "vitrinde yayında" },
    { label: "Ekip", value: stats.teams, sub: "ürün çıkardı" },
    { label: "Kategori", value: stats.activeCategories, sub: "en az bir ürünle" },
    { label: "Koleksiyonlarda", value: stats.inCollections, sub: "ürün yer alıyor" },
  ];

  return (
    <div className={styles.grid}>
      <section className={`${styles.card} ${styles.rhythm}`} aria-labelledby="stats-rhythm">
        <div className={styles.rhythm_text}>
          <h2 id="stats-rhythm" className={styles.statement}>
            {stats.recent > 0 ? (
              <>
                Son {stats.recentMonths} ayda <Count value={stats.recent} /> ürün yayımlandı
              </>
            ) : (
              <>Son {stats.recentMonths} ayda yeni ürün yayımlanmadı</>
            )}
          </h2>
          <p className={styles.note}>Ürünlerin vitrine çıktığı aya göre.</p>
        </div>
        <MonthChart months={stats.months} />
      </section>

      <ul role="list" className={`${styles.card} ${styles.facts}`} aria-label="Özet">
        {facts.map((fact, index) => (
          <li key={fact.label} className={styles.fact} style={{ "--i": index } as CSSProperties}>
            <span className={styles.fact_label}>{fact.label}</span>
            <span className={styles.fact_value}>
              <Count value={fact.value} />
            </span>
            <span className={styles.fact_sub}>{fact.sub}</span>
          </li>
        ))}
      </ul>

      <section className={styles.card} aria-labelledby="stats-categories">
        <h2 id="stats-categories" className={styles.card_title}>
          Kategoriye göre
        </h2>
        <BarList
          caption="Kategoriye göre ürün sayısı"
          head={["Kategori", "Ürün"]}
          rows={stats.categories}
        />
      </section>

      <section className={styles.card} aria-labelledby="stats-maturity">
        <h2 id="stats-maturity" className={styles.card_title}>
          Olgunluğa göre
        </h2>
        <BarList
          caption="Olgunluğa göre ürün sayısı"
          head={["Olgunluk", "Ürün"]}
          rows={stats.maturity}
        />
      </section>
    </div>
  );
}

/** Yükleniyor: kartların yerinde aynı ölçüde iskelet. */
export function StatsSkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="visually_hidden">Rakamlar yükleniyor…</span>
      <div className={styles.skeleton} aria-hidden>
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}
