import Link from "next/link";
import { AppIcon } from "@/shared/product-card/AppIcon";
import type { CatalogProduct } from "../catalog";
import { groupByPublishedMonth } from "../group-by-month";
import styles from "./NewReleasesTimeline.module.css";

/**
 * Top listede Yeni çıkanlar (DESIGN.md · Top listeler): yayın ayına göre gruplu zaman çizelgesi
 * (İstanbul saati, en yeni ay üstte, en üstteki noktası amber). Her ürün küçük kart: kare kapak
 * (yoksa baş harfli yedek ikon), ad ve kategori; kart ürün sayfasına gider. Sayfa başlığı (h1) ve
 * açıklaması sayfadadır; ay başlıkları h2'dir.
 */
export function NewReleasesTimeline({
  products,
  covers,
  morphIds,
}: {
  products: readonly CatalogProduct[];
  covers: ReadonlyMap<string, string | null>;
  /** İkonu ürün sayfasına dönüşecek ürünler; verilmezse hepsi. */
  morphIds?: ReadonlySet<string>;
}) {
  const groups = groupByPublishedMonth(products);
  return (
    <ol className={styles.timeline}>
      {groups.map((group, index) => {
        const headingId = `new-releases-${group.key}`;
        return (
          <li
            key={group.key}
            className={styles.group}
            data-current={index === 0 ? "" : undefined}
            aria-labelledby={headingId}
          >
            <span className={styles.dot} aria-hidden="true" />
            <div className={styles.label}>
              <h2 id={headingId} className={styles.month}>
                {group.title}
              </h2>
              <span className={styles.year}>{group.year}</span>
            </div>
            <ul className={styles.cards}>
              {group.items.map((product) => (
                <li key={product.id}>
                  <Link href={`/showcase/${product.slug}`} prefetch={false} className={styles.card}>
                    <AppIcon
                      name={product.name}
                      coverUrl={covers.get(product.id) ?? null}
                      size="sm"
                      transitionName={
                        !morphIds || morphIds.has(product.id) ? `icon-${product.slug}` : undefined
                      }
                    />
                    <span className={styles.text}>
                      <span className={styles.name}>{product.name}</span>
                      <span className={styles.meta}>{product.category}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}
