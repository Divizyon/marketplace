import { Eye } from "lucide-react";
import Link from "next/link";
import { CoverImage } from "@/shared/product-card/CoverImage";
import { initialOf, toneOf } from "@/shared/ui/CategoryGlyph";
import tone from "@/shared/ui/tone.module.css";
import type { CatalogProduct, RankChange } from "../catalog";
import { RankChangeMark, rankChangeLabel } from "./RankChangeMark";
import styles from "./viewed_podium.module.css";

export function viewed_podium({
  products,
  covers,
  changes,
}: {
  products: readonly CatalogProduct[];
  covers: ReadonlyMap<string, string | null>;
  changes?: ReadonlyMap<string, RankChange>;
}) {
  return (
    <ol
      className={styles.podium}
      role="list"
      aria-label={`En çok ziyaret edilen ilk ${products.length} ürün`}
    >
      {products.map((product, index) => {
        const cover = covers.get(product.id);
        const views = product.views30d.toLocaleString("tr-TR");
        const fallback = (
          <span className={styles.letter} aria-hidden>
            {initialOf(product.name)}
          </span>
        );
        return (
          <li key={product.id}>
            <Link
              href={`/showcase/${product.slug}`}
              prefetch={false}
              className={styles.card}
              aria-label={`${index + 1}. ${product.name} ürününü incele, son 30 günde ${views} ziyaret${rankChangeLabel(changes?.get(product.id))}`}
            >
              <span className={styles.rank} aria-hidden>
                {index + 1}
              </span>
              <span
                className={`${styles.poster} ${tone.tone}`}
                data-tone={toneOf(product.category || product.name)}
              >
                {cover ? (
                  <CoverImage src={cover} className={styles.image} fallback={fallback} />
                ) : (
                  fallback
                )}
                {product.category ? <span className={styles.badge}>{product.category}</span> : null}
              </span>
              <span className={styles.name}>{product.name}</span>
              <span className={styles.views}>
                <Eye size={12} strokeWidth={2.4} aria-hidden />
                {views} ziyaret
                <RankChangeMark change={changes?.get(product.id)} />
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
