import { ThumbsUp } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { AppIcon } from "@/shared/product-card/AppIcon";
import type { CatalogProduct } from "../catalog";
import styles from "./LikedPodium.module.css";

/**
 * "En çok beğenilenler" vitrini (DESIGN.md · Top listeler): ilk üç ürün ışıklı vitrin kasasında.
 * Birincisi ortada ve en yüksek; ikinci solda, üçüncü sağda. Satırın tamamı ürün sayfasına gider.
 */
export function LikedPodium({
  products,
  covers,
}: {
  /** En çok 3 ürün, sıralı (1. en çok beğenilen). */
  products: readonly CatalogProduct[];
  covers: ReadonlyMap<string, string | null>;
}) {
  const total = products.reduce((sum, product) => sum + product.likes, 0);
  return (
    <div className={styles.wrap}>
      <ol role="list" className={styles.podium} data-count={products.length}>
        {products.map((product, index) => (
          <li
            key={product.id}
            className={styles.slot}
            data-place={index + 1}
            style={{ "--i": index } as CSSProperties}
          >
            <Link
              href={`/showcase/${product.slug}`}
              prefetch={false}
              className={styles.case}
              aria-label={`${index + 1}. ${product.name} ürününü incele`}
            >
              <span className={styles.plate_top} aria-hidden>
                <b>0{index + 1}</b>
                {index === 0 ? "En çok beğenilen" : index === 1 ? "İkinci" : "Üçüncü"}
              </span>
              <span className={styles.window} aria-hidden>
                <span className={styles.beam} />
                <AppIcon
                  name={product.name}
                  coverUrl={covers.has(product.id) ? covers.get(product.id) : undefined}
                  size="xl"
                  transitionName={`icon-${product.slug}`}
                  className={styles.icon}
                />
                <span className={styles.plinth} />
              </span>
              <span className={styles.label}>
                <span className={styles.name}>{product.name}</span>
                {product.category ? (
                  <span className={styles.category}>{product.category}</span>
                ) : null}
                <span className={styles.meta}>
                  <span className={styles.likes}>
                    <ThumbsUp size={13} strokeWidth={2.4} aria-hidden />
                    {product.likes} beğeni
                  </span>
                  <span className={styles.get} aria-hidden>
                    İncele
                  </span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <p className={styles.total}>
        <strong>{total}</strong> beğeni, ilk {products.length} ürün
      </p>
    </div>
  );
}
