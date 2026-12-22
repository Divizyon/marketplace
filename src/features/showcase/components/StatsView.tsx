import {
  ChevronDown,
  CircleHelp,
  CirclePause,
  FlaskConical,
  Layers,
  Presentation,
  Rocket,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { missingInfoScopeNote } from "@/shared/product-rules/missing-info";
import type { Result } from "@/shared/result";
import { CategoryGlyph, toneOf } from "@/shared/ui/CategoryGlyph";
import tone from "@/shared/ui/tone.module.css";
import type { CatalogStats, StatRow } from "../catalog";
import type { MissingRow } from "../missing-info";
import styles from "./StatsView.module.css";

const number = new Intl.NumberFormat("tr-TR");

const MATURITY_ICONS: Record<string, LucideIcon> = {
  Demo: Presentation,
  Beta: FlaskConical,
  Yayında: Rocket,
  Durduruldu: CirclePause,
  Belirtilmemiş: CircleHelp,
};

/** Çubuk satırının başındaki küçük ikon: kategori/birim kategori ikonuyla, olgunluk kendi ikonuyla. */
type Glyph = "category" | "maturity";

function RowGlyph({ glyph, label, group }: { glyph: Glyph; label: string; group?: boolean }) {
  const icon = group ? Layers : glyph === "maturity" ? MATURITY_ICONS[label] : undefined;
  if (!icon) return glyph === "category" && !group ? <CategoryGlyph label={label} /> : null;
  const Icon = icon;
  return (
    <span aria-hidden data-tone={toneOf(label)} className={`${tone.tone} ${tone.glyph}`}>
      <Icon className={tone.glyph_icon} strokeWidth={2.2} />
    </span>
  );
}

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
  rows: readonly StatRow[];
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
          <tr key={row.href ?? row.label}>
            <th scope="row">{row.href ? <Link href={row.href}>{row.label}</Link> : row.label}</th>
            <td>{row.count}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Dönem sütunları: tek seri, tek amber ton; değer sütunun üstünde yazılı. Dönemsiz satır gridir. */
function PeriodChart({ periods }: { periods: CatalogStats["periods"] }) {
  const max = Math.max(1, ...periods.map((p) => p.count));
  return (
    <figure className={styles.months}>
      <DataTable caption="Döneme göre ürün" head={["Dönem", "Ürün"]} rows={periods} />
      <div
        className={styles.columns}
        style={{ "--cols": periods.length } as CSSProperties}
        aria-hidden
      >
        {periods.map((period, index) => {
          const column = (
            <>
              <span className={styles.column_value}>{period.count}</span>
              <span className={styles.column_track}>
                <span
                  className={styles.column_bar}
                  data-zero={period.count === 0 || period.muted ? "" : undefined}
                />
              </span>
              <span className={styles.column_label}>{period.label}</span>
            </>
          );
          const style = { "--i": index, "--h": period.count / max } as CSSProperties;
          return period.href ? (
            <Link
              key={period.href ?? period.label}
              href={period.href}
              className={styles.column}
              style={style}
              tabIndex={-1}
            >
              {column}
            </Link>
          ) : (
            <div key={period.href ?? period.label} className={styles.column} style={style}>
              {column}
            </div>
          );
        })}
      </div>
    </figure>
  );
}

/** Bir çubuk satırı: href varsa vitrini süzen bağlantı, yoksa düz satır. */
function BarRow({
  row,
  index,
  max,
  glyph,
}: {
  row: StatRow;
  index: number;
  max: number;
  glyph?: Glyph;
}) {
  const style = { "--i": Math.min(index, 10), "--w": row.count / max } as CSSProperties;
  const content = (
    <>
      <span className={styles.bar_label}>
        {glyph ? <RowGlyph glyph={glyph} label={row.label} /> : null}
        <span className={styles.bar_name}>{row.label}</span>
      </span>
      <span className={styles.bar_track}>
        <span
          className={styles.bar}
          data-zero={row.count === 0 ? "" : undefined}
          data-muted={row.muted ? "" : undefined}
        />
      </span>
      <span className={styles.bar_value}>{row.count}</span>
    </>
  );
  return row.href ? (
    <Link
      href={row.href}
      className={`${styles.bar_row} ${styles.bar_link}`}
      style={style}
      tabIndex={-1}
    >
      {content}
    </Link>
  ) : (
    <div className={styles.bar_row} style={style}>
      {content}
    </div>
  );
}

/** Yatay çubuk listesi: ad, çubuk, sayı. `group` içeren satır açılır ("+6 kategori"). */
function BarList({
  caption,
  head,
  rows,
  glyph,
}: {
  caption: string;
  head: [string, string];
  rows: readonly StatRow[];
  glyph?: Glyph;
}) {
  const max = Math.max(1, ...rows.flatMap((r) => r.group ?? [r]).map((r) => r.count));
  return (
    <>
      <DataTable caption={caption} head={head} rows={rows.flatMap((r) => r.group ?? [r])} />
      <ul className={styles.bars} aria-hidden>
        {rows.map((row, index) => (
          <li key={row.href ?? row.label}>
            {row.group ? (
              <details className={styles.bar_group}>
                <summary className={`${styles.bar_row} ${styles.bar_summary}`} tabIndex={-1}>
                  <span className={styles.bar_label}>
                    {glyph ? <RowGlyph glyph={glyph} label={row.label} group /> : null}
                    <span className={styles.bar_name}>{row.label}</span>
                    <ChevronDown className={styles.bar_chevron} size={14} aria-hidden />
                  </span>
                  <span className={styles.bar_track} />
                  <span className={styles.bar_value}>{row.count}</span>
                </summary>
                <ul className={`${styles.bars} ${styles.bars_nested}`}>
                  {row.group.map((child, i) => (
                    <li key={child.href ?? child.label}>
                      <BarRow row={child} index={i} max={max} glyph={glyph} />
                    </li>
                  ))}
                </ul>
              </details>
            ) : (
              <BarRow row={row} index={index} max={max} glyph={glyph} />
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * Eksik bilgiler (yalnız Program Ekibi, T-172): sayılar /review/missing-info ile aynı ortak tanımdan
 * gelir; her satır o sayfanın ilgili filtresini açar.
 */
function MissingInfoCard({ missing }: { missing: Result<MissingRow[]> }) {
  return (
    <section className={`${styles.card} ${styles.wide}`} aria-labelledby="stats-missing">
      <div>
        <h2 id="stats-missing" className={styles.card_title}>
          Eksik bilgiler
        </h2>
        <p className={styles.note}>
          Yalnızca Program Ekibi görür. {missingInfoScopeNote()}. Bir satıra basınca eksik bilgiler
          sayfası açılır.
        </p>
      </div>
      {missing.ok ? (
        <ul role="list" className={styles.missing}>
          {missing.data.map((row) => (
            <li key={row.key}>
              <Link
                href={row.href}
                className={`${styles.missing_item} ${styles.missing_summary} ${styles.bar_link}`}
              >
                <span>{row.label}</span>
                <span className={styles.bar_value}>{number.format(row.count)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.note}>{missing.error}</p>
      )}
    </section>
  );
}

/** İnsan sayıları (T-163): ekip sayısı bilgi şeridiyle aynı kaynaktan. Okunamadıysa kart çizilmez. */
function PeopleCard({ people, teams }: { people: CatalogStats["people"]; teams: number }) {
  if (!people) return null;
  const items = [
    { label: "Katılımcı", value: people.participants, sub: "ürün ekiplerinde" },
    { label: "Mentor", value: people.mentors, sub: "bu ekiplere eşlik eden" },
    { label: "Ekip", value: teams, sub: "ürün çıkaran" },
  ];
  return (
    <section className={`${styles.card} ${styles.wide}`} aria-labelledby="stats-people">
      <div>
        <h2 id="stats-people" className={styles.card_title}>
          İnsan sayıları
        </h2>
        <p className={styles.note}>Vitrinde yayında olan ürünleri çıkaranlar.</p>
      </div>
      <ul role="list" className={styles.people}>
        {items.map((item) => (
          <li key={item.label} className={styles.fact}>
            <span className={styles.fact_label}>{item.label}</span>
            <span className={styles.fact_value}>
              <Count value={item.value} />
            </span>
            <span className={styles.fact_sub}>{item.sub}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Son 30 günün bir listesi: başlık ve ilk 5 ürün; boşsa tek cümle. */
function Highlight({
  title,
  unit,
  rows,
  empty,
}: {
  title: string;
  unit: string;
  rows: readonly StatRow[];
  empty: string;
}) {
  return (
    <div className={styles.highlight}>
      <h3 className={styles.highlight_title}>{title}</h3>
      {rows.length > 0 ? (
        <BarList
          caption={`Son 30 günde ${title.toLocaleLowerCase("tr")}`}
          head={["Ürün", unit]}
          rows={rows}
        />
      ) : (
        <p className={styles.note}>{empty}</p>
      )}
    </div>
  );
}

/**
 * İstatistikler (DESIGN.md · İstatistikler): dönemlere göre ürün sütunları, bilgi şeridi (toplam, ekip,
 * kategori, koleksiyonlarda), kategoriye ve olgunluğa göre dağılım. Yalnız vitrindeki Yayında
 * ürünlerden hesaplanır; istisna, kapsamını kendi notunda yazan "Eksik bilgiler" kartıdır (T-172).
 */
export function StatsView({
  stats,
  missing,
}: {
  stats: CatalogStats;
  missing?: Result<MissingRow[]> | null;
}) {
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
    { label: "Ürün çıkaran ekip", value: stats.teams, sub: "kişi değil, ekip sayısı" },
    { label: "Kategori", value: stats.activeCategories, sub: "en az bir ürünle" },
    { label: "Koleksiyonlarda", value: stats.inCollections, sub: "ürün yer alıyor" },
  ];

  return (
    <div className={styles.grid}>
      <section className={`${styles.card} ${styles.rhythm}`} aria-labelledby="stats-rhythm">
        <div className={styles.rhythm_text}>
          <h2 id="stats-rhythm" className={styles.statement}>
            <Count value={stats.total} /> ürün, dönem dönem
          </h2>
          <p className={styles.note}>Ürünlerin ait olduğu program dönemine göre.</p>
        </div>
        <PeriodChart periods={stats.periods} />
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

      <PeopleCard people={stats.people} teams={stats.teams} />

      <div className={styles.pair}>
        <section className={styles.card} aria-labelledby="stats-categories">
          <h2 id="stats-categories" className={styles.card_title}>
            Kategoriye göre
          </h2>
          <BarList
            caption="Kategoriye göre ürün sayısı"
            head={["Kategori", "Ürün"]}
            rows={stats.categories}
            glyph="category"
          />
        </section>

        <div className={styles.stack}>
          <section className={styles.card} aria-labelledby="stats-maturity">
            <h2 id="stats-maturity" className={styles.card_title}>
              Olgunluğa göre
            </h2>
            <BarList
              caption="Olgunluğa göre ürün sayısı"
              head={["Olgunluk", "Ürün"]}
              rows={stats.maturity}
              glyph="maturity"
            />
          </section>

          <section className={styles.card} aria-labelledby="stats-units">
            <h2 id="stats-units" className={styles.card_title}>
              Birime göre
            </h2>
            <BarList
              caption="Birime göre ürün sayısı"
              head={["Birim", "Ürün"]}
              rows={stats.units}
              glyph="category"
            />
          </section>
        </div>
      </div>

      <section className={`${styles.card} ${styles.wide}`} aria-labelledby="stats-highlights">
        <div>
          <h2 id="stats-highlights" className={styles.card_title}>
            Son 30 günün öne çıkanları
          </h2>
          <p className={styles.note}>Her listede ilk 5 ürün.</p>
        </div>
        <div className={styles.highlights}>
          <Highlight
            title="En çok bakılanlar"
            unit="Görüntülenme"
            rows={stats.topViewed}
            empty="Son 30 günde görüntülenen ürün yok."
          />
          <Highlight
            title="En çok kaydedilenler"
            unit="Kaydetme"
            rows={stats.topSaved}
            empty="Son 30 günde kaydedilen ürün yok."
          />
          <Highlight
            title="Koleksiyona eklenenler"
            unit="Koleksiyon"
            rows={stats.topCollected}
            empty="Son 30 günde koleksiyona eklenen ürün yok."
          />
        </div>
      </section>

      {missing ? <MissingInfoCard missing={missing} /> : null}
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
