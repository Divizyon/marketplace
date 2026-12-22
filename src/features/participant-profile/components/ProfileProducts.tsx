import Link from "next/link";
import { CoverImage } from "@/shared/product-card/CoverImage";
import badge from "@/shared/ui/badge.module.css";
import { initialOf, toneOf } from "@/shared/ui/CategoryGlyph";
import layout from "@/shared/ui/layout.module.css";
import tone from "@/shared/ui/tone.module.css";
import type { ProfileProductCard, PublicProfilePage } from "../public-profile";
import styles from "./ProfileProducts.module.css";

export const NO_PRODUCTS_TEXT = "Henüz vitrinde ürünü yok.";

/** "Ürünler" sekmesi: öne çıkanlar (AC-7.1.1-04), ardından diğerleri; arşivlenenler sonda. */
export function ProfileProducts({
  page,
}: {
  page: Pick<PublicProfilePage, "featured" | "products" | "archived">;
}) {
  const { featured } = page;
  const others = [...page.products, ...page.archived];
  if (featured.length + others.length === 0) {
    return <p className={layout.muted}>{NO_PRODUCTS_TEXT}</p>;
  }
  return (
    <>
      {featured.length > 0 ? (
        <section aria-labelledby="profile-featured-title" className={styles.section}>
          <h2 id="profile-featured-title">Öne çıkan</h2>
          <ProductList items={featured} featured />
        </section>
      ) : null}
      {others.length > 0 ? (
        <section aria-labelledby="profile-products-title" className={styles.section}>
          <h2 id="profile-products-title">{featured.length > 0 ? "Diğer ürünler" : "Ürünler"}</h2>
          <ProductList items={others} />
        </section>
      ) : null}
    </>
  );
}

function ProductList({
  items,
  featured = false,
}: {
  items: readonly ProfileProductCard[];
  featured?: boolean;
}) {
  return (
    <ul className={featured ? `${styles.grid} ${styles.featured}` : styles.grid}>
      {items.map((item) => (
        <li key={item.product_id}>
          <ProductLink item={item} />
        </li>
      ))}
    </ul>
  );
}

/** Kapaklı kart; tamamı ürün sayfasına giden tek bağlantıdır. */
function ProductLink({ item }: { item: ProfileProductCard }) {
  const { name, summary, category, coverUrl } = item.card;
  const placeholder = (
    <span
      aria-hidden
      data-tone={toneOf(name)}
      className={`${styles.media} ${styles.placeholder} ${tone.tone}`}
    >
      {initialOf(name)}
    </span>
  );
  return (
    <Link href={`/showcase/${item.slug}`} prefetch={false} className={styles.card}>
      <span className={styles.frame}>
        {coverUrl ? (
          <CoverImage src={coverUrl} className={styles.media} fallback={placeholder} />
        ) : (
          placeholder
        )}
      </span>
      <span className={styles.text}>
        <h3 className={styles.name}>{name}</h3>
        {summary ? <span className={styles.summary}>{summary}</span> : null}
        <span className={`${badge.badges} ${styles.tags}`}>
          {item.role_label ? (
            <span className={`${badge.badge} ${badge.accent}`}>
              <span className="visually_hidden">Rolü: </span>
              {item.role_label}
            </span>
          ) : null}
          {category ? <span className={badge.badge}>{category}</span> : null}
          {item.archived ? <span className={badge.badge}>Arşiv</span> : null}
        </span>
      </span>
    </Link>
  );
}
