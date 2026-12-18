import Link from "next/link";
import badge from "@/shared/ui/badge.module.css";
import { buttonClass } from "@/shared/ui/Button";
import layout from "@/shared/ui/layout.module.css";
import { DISCOVERY_PATH } from "../discovery-paths";
import type {
  CountedCollection,
  FeaturedCollectionData,
  HomeCollectionsData,
} from "../discovery-queries";
import { PUBLIC_COLLECTION_PATH } from "../paths";
import { CollectionCard, CollectionCover } from "./CollectionCard";
import { CollectionProductCards } from "./CollectionProductCards";
import theme from "./CollectionTheme.module.css";
import styles from "./HomeCollections.module.css";

/**
 * Vitrin ana sayfasındaki koleksiyon alanları (T-130). Okuma sayfada başlatılır, burada beklenir;
 * ürün listesiyle aynı <Suspense> içinde kaldığı için liste sonradan aşağı kaymaz.
 */
export async function HomeCollections({ data }: { data: Promise<HomeCollectionsData> }) {
  const { featured, strip } = await data;
  return (
    <>
      {featured ? <FeaturedCollection collection={featured} /> : null}
      {strip.length > 0 ? <CollectionStrip collections={strip} /> : null}
    </>
  );
}

/** Öne çıkan koleksiyon (AC-8.2.2-01): büyük kapak, başlık, kısa açıklama ve ilk 4 ürün. */
export function FeaturedCollection({ collection }: { collection: FeaturedCollectionData }) {
  return (
    <section aria-labelledby="featured-collection-title" className={styles.featured}>
      <div
        className={
          collection.color_theme ? `${styles.intro} ${theme[collection.color_theme]}` : styles.intro
        }
      >
        <CollectionCover title={collection.title} url={collection.cover_url} large />
        <div className={styles.text}>
          <span className={`${badge.badge} ${badge.accent}`}>Öne çıkan</span>
          <h2 id="featured-collection-title" className={styles.title}>
            {collection.title}
          </h2>
          {collection.description ? <p className={layout.muted}>{collection.description}</p> : null}
          <Link
            href={PUBLIC_COLLECTION_PATH(collection.slug)}
            className={buttonClass({ variant: "secondary" })}
          >
            Koleksiyonu incele
          </Link>
        </div>
      </div>
      {collection.products.length > 0 ? (
        <CollectionProductCards products={collection.products} />
      ) : null}
    </section>
  );
}

/** "Koleksiyonlar" şeridi (AC-8.2.2-02): yatay kaydırılan kartlar ve "Tümünü gör". */
export function CollectionStrip({ collections }: { collections: readonly CountedCollection[] }) {
  return (
    <section aria-labelledby="collections-title" className={layout.stack}>
      <div className={styles.strip_header}>
        <h2 id="collections-title">Koleksiyonlar</h2>
        <Link
          href={DISCOVERY_PATH}
          className={buttonClass({ variant: "text" })}
          aria-label="Tümünü gör: koleksiyonlar"
        >
          Tümünü gör
        </Link>
      </div>
      <ul className={styles.strip}>
        {collections.map((collection) => (
          <li key={collection.id}>
            <CollectionCard collection={collection} heading="h3" />
          </li>
        ))}
      </ul>
    </section>
  );
}
