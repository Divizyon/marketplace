import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { AppIcon } from "@/shared/product-card/AppIcon";
import { buttonClass } from "@/shared/ui/Button";
import { WheelStrip } from "@/shared/ui/WheelStrip";
import { DISCOVERY_PATH } from "../discovery-paths";
import type {
  CountedCollection,
  FeaturedCollectionData,
  HomeCollectionsData,
} from "../discovery-queries";
import { PUBLIC_COLLECTION_PATH } from "../paths";
import { CollectionCard, CollectionCover } from "./CollectionCard";
import theme from "./CollectionTheme.module.css";
import styles from "./HomeCollections.module.css";

/**
 * Vitrin ana sayfasındaki koleksiyon alanları (T-130). Okuma sayfada başlatılır, burada beklenir;
 * ürün listesiyle aynı <Suspense> içinde kaldığı için liste sonradan aşağı kaymaz. `lead` (vitrin
 * karuseli) solda, öne çıkan koleksiyon sağında durur; biri yoksa diğeri tüm genişliği alır.
 * `children` (ürün rafları) üst satırla koleksiyon rafı arasına girer: önce ürünler gelir.
 */
export async function HomeCollections({
  data,
  lead,
  children,
}: {
  data: Promise<HomeCollectionsData>;
  lead?: ReactNode;
  children?: ReactNode;
}) {
  const { featured, strip } = await data;
  return (
    <>
      {lead || featured ? (
        <div className={styles.top}>
          {lead}
          {featured ? <FeaturedCollection collection={featured} /> : null}
        </div>
      ) : null}
      {children}
      {strip.length > 0 ? <CollectionStrip collections={strip} /> : null}
    </>
  );
}

/** Kenar kartında en fazla bu kadar ürün satırı görünür. */
const SIDE_PRODUCTS = 3;

/**
 * Öne çıkan koleksiyon (AC-8.2.2-01): vitrin karuselinin sağındaki dikey hikâye kartı. Kapak ve
 * başlık koleksiyonu açar; altta aynı kartın içinde ilk üç ürün küçük ikon satırı olarak.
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
        <ul className={styles.products}>
          {collection.products.slice(0, SIDE_PRODUCTS).map((product) => (
            <li key={product.id}>
              <Link
                href={`/showcase/${product.slug}`}
                className={styles.product}
                aria-label={`${product.name} ürününü incele`}
              >
                <AppIcon name={product.name} coverUrl={product.coverUrl} size="sm" />
                <span className={styles.product_text}>
                  <span className={styles.product_name}>{product.name}</span>
                  <span className={styles.product_category}>{product.category}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/**
 * "Koleksiyonlar" rafı (AC-8.2.2-02) ve "Tümünü gör". Fareli geniş ekranda ilk beş afiş yelpaze
 * olarak açılır (T-141), dokunmatikte yatay kayan raftır; düzen yalnız CSS'tedir.
 */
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
      <WheelStrip className={styles.strip}>
        {collections.map((collection) => (
          <li key={collection.id}>
            <CollectionCard collection={collection} heading="h3" />
          </li>
        ))}
      </WheelStrip>
    </section>
  );
}
