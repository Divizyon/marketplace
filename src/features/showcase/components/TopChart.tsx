import { Eye, ThumbsUp, TrendingUp } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { AppIcon } from "@/shared/product-card/AppIcon";
import { formatDate } from "@/shared/format";
import { type CatalogProduct, type ChartKey, type RankChange, viewGrowth } from "../catalog";
import { RankChangeMark, rankChangeLabel } from "./RankChangeMark";
import styles from "./TopChart.module.css";

/** Satırın ikinci bilgisi: listenin neye göre sıralandığı. */
function detail(product: CatalogProduct, chart: ChartKey, compact_views: boolean): ReactNode {
  if (chart === "bakilan" && compact_views) {
    return (
      <>
        <Eye size={12} strokeWidth={2.4} className={styles.detail_icon} aria-hidden />
        {product.views30d.toLocaleString("tr-TR")} ziyaret
      </>
    );
  }
  if (chart === "begenilen") {
    return (
      <>
        <ThumbsUp size={12} strokeWidth={2.4} className={styles.detail_icon} aria-hidden />
        {product.likes} beğeni
      </>
    );
  }
  if (chart === "yukselen") {
    return (
      <>
        <TrendingUp size={12} strokeWidth={2.4} className={styles.detail_icon} aria-hidden />+
        {viewGrowth(product).toLocaleString("tr-TR")} ziyaret
      </>
    );
  }
  if (chart === "bakilan") return `Son 30 günde ${product.views30d} ziyaret`;
  if (chart === "secilen") return `${product.collectionCount} koleksiyonda`;
  const date = chart === "guncel" ? product.updatedAt : product.publishedAt;
  if (!date) return null;
  return `${chart === "guncel" ? "Güncellendi" : "Yayımlandı"} ${formatDate(date)}`;
}

/**
 * Top liste (DESIGN.md · Top listeler): numaralı sıra, ikon, ad, kategori ve "İncele". Masaüstünde
 * sıra iki sütunda yukarıdan aşağı akar. Satırın tamamı ürün sayfasına gider; ikon ürün
 * sayfasındaki ikona dönüşür; `morphIds` verilirse yalnız o ürünlerin ikonu geçiş adı taşır.
 */
export function TopChart({
  products,
  chart,
  covers,
  morphIds,
  offset = 0,
  changes,
}: {
  products: readonly CatalogProduct[];
  chart: ChartKey;
  covers: ReadonlyMap<string, string | null>;
  morphIds?: ReadonlySet<string>;
  /** Vitrin podyumu ilk ürünleri aldıysa sıra numarası bu kadar ileriden başlar. */
  offset?: number;
  /** Bir haftalık sıra değişimi; verilmezse çizilmez. */
  changes?: ReadonlyMap<string, RankChange>;
}) {
  const half = Math.ceil(products.length / 2);
  return (
    <ol
      start={offset + 1}
      data-viewed-list={chart === "bakilan" && offset > 0 ? "" : undefined}
      role="list"
      className={styles.list}
      style={{ "--rows": half } as CSSProperties}
    >
      {products.map((product, index) => {
        const place = index + offset + 1;
        const info = detail(product, chart, offset > 0);
        return (
          <li
            key={product.id}
            className={styles.item}
            style={{ "--i": Math.min(index, 10) } as CSSProperties}
          >
            <Link
              href={`/showcase/${product.slug}`}
              prefetch={false}
              className={styles.row}
              aria-label={`${place}. ${product.name} ürününü incele${rankChangeLabel(changes?.get(product.id))}`}
            >
              <span className={styles.rank} data-top={place <= 3 ? "" : undefined} aria-hidden>
                {place}
              </span>
              <AppIcon
                className={styles.icon}
                name={product.name}
                coverUrl={covers.has(product.id) ? covers.get(product.id) : undefined}
                transitionName={
                  !morphIds || morphIds.has(product.id) ? `icon-${product.slug}` : undefined
                }
              />
              <span className={styles.text}>
                <span className={styles.name}>{product.name}</span>
                {product.category ? (
                  <span className={styles.category}>{product.category}</span>
                ) : null}
                {info ? (
                  <span className={styles.detail}>
                    {info}
                    <RankChangeMark change={changes?.get(product.id)} />
                  </span>
                ) : null}
              </span>
              <span className={styles.get} aria-hidden>
                İncele
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

/** Yükleniyor: satırların yerinde aynı ölçüde iskelet. */
export function TopChartSkeleton() {
  return (
    <div role="status" aria-busy="true" className={styles.skeleton}>
      <span className="visually_hidden">Liste yükleniyor…</span>
      <div className={styles.skeleton_controls} aria-hidden />
      <ul className={styles.list} style={{ "--rows": 5 } as CSSProperties} aria-hidden>
        {Array.from({ length: 10 }, (_, index) => (
          <li key={index} className={styles.skeleton_row}>
            <span className={styles.skeleton_icon} />
            <span className={styles.skeleton_line} />
          </li>
        ))}
      </ul>
    </div>
  );
}
