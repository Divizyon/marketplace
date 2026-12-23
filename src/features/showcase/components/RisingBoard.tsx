import { TrendingUp } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { AppIcon } from "@/shared/product-card/AppIcon";
import { CoverImage } from "@/shared/product-card/CoverImage";
import { initialOf, toneOf } from "@/shared/ui/CategoryGlyph";
import tone from "@/shared/ui/tone.module.css";
import { type CatalogProduct, viewGrowth } from "../catalog";
import styles from "./RisingBoard.module.css";

const number = (value: number) => value.toLocaleString("tr-TR");

/**
 * "Haftanın yükselenleri" (DESIGN.md · Top listeler): birinci geniş kapaklı kartta, diğerleri iki
 * sütunda. Her üründe önceki ve son 7 günün ziyareti iki çubukla karşılaştırılır.
 */
export function RisingBoard({
  products,
  covers,
  icons,
}: {
  products: readonly CatalogProduct[];
  covers: ReadonlyMap<string, string | null>;
  icons: ReadonlyMap<string, string | null>;
}) {
  // Çubuklar ortak ölçekte: bütün kartlar birbiriyle karşılaştırılabilir.
  const max = Math.max(...products.map((p) => Math.max(p.trend!.views7d, p.trend!.viewsPrev7d)));
  return (
    <ol role="list" className={styles.board}>
      {products.map((product, index) => {
        const { views7d, viewsPrev7d } = product.trend!;
        const growth = number(viewGrowth(product));
        const cover = covers.get(product.id);
        const letter = <span className={styles.letter}>{initialOf(product.name)}</span>;
        return (
          <li
            key={product.id}
            className={styles.item}
            style={{ "--i": Math.min(index, 10) } as CSSProperties}
          >
            <Link
              href={`/showcase/${product.slug}`}
              prefetch={false}
              className={styles.card}
              aria-label={`${index + 1}. ${product.name} ürününü incele, son 7 günde ${number(views7d)}, önceki 7 günde ${number(viewsPrev7d)} ziyaret`}
            >
              {index === 0 ? (
                <span
                  className={`${styles.cover} ${tone.tone}`}
                  data-tone={toneOf(product.name)}
                  aria-hidden
                >
                  {cover ? <CoverImage src={cover} fallback={letter} /> : letter}
                </span>
              ) : (
                <AppIcon
                  name={product.name}
                  coverUrl={icons.has(product.id) ? icons.get(product.id) : undefined}
                  transitionName={`icon-${product.slug}`}
                />
              )}
              <span className={styles.body}>
                <span className={styles.head}>
                  <span className={styles.title}>
                    <span className={styles.name}>{product.name}</span>
                    <span className={styles.category}>{product.category}</span>
                  </span>
                  <span className={styles.growth}>
                    <TrendingUp strokeWidth={2.6} aria-hidden />+{growth}
                  </span>
                </span>
                <span className={styles.bars} aria-hidden>
                  <span>Önceki 7 gün</span>
                  <Bar value={viewsPrev7d} max={max} />
                  <span>Son 7 gün</span>
                  <Bar value={views7d} max={max} now />
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

function Bar({ value, max, now }: { value: number; max: number; now?: boolean }) {
  return (
    <span className={styles.track}>
      <span
        className={styles.bar}
        data-now={now ? "" : undefined}
        style={{ "--share": value / max } as CSSProperties}
      />
      <b>{number(value)}</b>
    </span>
  );
}
