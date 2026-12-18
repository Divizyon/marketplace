import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { buttonClass } from "@/shared/ui/Button";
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

/**
 * Öne çıkan koleksiyon (AC-8.2.2-01): hikâye kartı. Üstte kapak ve başlık (koleksiyona giden tek
 * bağlantı), altta aynı kartın içinde ilk 4 ürün uygulama satırı olarak.
 */
export function FeaturedCollection({ collection }: { collection: FeaturedCollectionData }) {
  return (
    <section
      aria-labelledby="featured-collection-title"
      className={
        collection.color_theme ? `${styles.story} ${theme[collection.color_theme]}` : styles.story
      }
    >
      <Link href={PUBLIC_COLLECTION_PATH(collection.slug)} className={styles.hero}>
        <CollectionCover
          title={collection.title}
          url={collection.cover_url}
          className={styles.hero_cover}
        />
        <span className={styles.hero_shade} aria-hidden />
        <span className={styles.hero_text}>
          <span className={styles.flag}>Öne çıkan koleksiyon</span>
          <h2 id="featured-collection-title" className={styles.hero_title}>
            {collection.title}
          </h2>
          {collection.description ? (
            <span className={styles.hero_description}>{collection.description}</span>
          ) : null}
          <span className={styles.hero_action}>
            Koleksiyonu incele
            <ChevronRight size={18} aria-hidden />
          </span>
        </span>
      </Link>
      {collection.products.length > 0 ? (
        <div className={styles.products}>
          <CollectionProductCards products={collection.products} />
        </div>
      ) : null}
    </section>
  );
}

/** "Koleksiyonlar" rafı (AC-8.2.2-02): yatay kayan afişler ve "Tümünü gör". */
export function CollectionStrip({ collections }: { collections: readonly CountedCollection[] }) {
  return (
    <section aria-labelledby="collections-title" className={styles.shelf}>
      <div className={styles.shelf_header}>
        <h2 id="collections-title">
          <Link href={DISCOVERY_PATH} className={styles.shelf_link}>
            Koleksiyonlar
            <ChevronRight size={22} strokeWidth={2.5} aria-hidden />
          </Link>
        </h2>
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
