import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { AppIcon } from "@/shared/product-card/AppIcon";
import type { FeaturedCollectionData } from "../discovery-queries";
import { PUBLIC_COLLECTION_PATH } from "../paths";
import { CollectionCover } from "./CollectionCard";
import styles from "./HomeCollections.module.css";

/** Kenar kartında en fazla bu kadar ürün satırı görünür. */
const SIDE_PRODUCTS = 3;

/**
 * Dikey hikâye kartının içi (DESIGN.md · Hikâye kartı): kapak ve başlık koleksiyonu açar, altta
 * aynı kartın içinde ilk üç ürün küçük ikon satırı olarak. `flag` kapaktaki amber etikettir.
 * Öne çıkan koleksiyon ve alan koleksiyonlarının döndüğü kart aynı içeriği kullanır.
 */
export function CollectionStory({
  collection,
  flag,
  heading_id,
}: {
  collection: FeaturedCollectionData;
  flag: string;
  heading_id: string;
}) {
  return (
    <>
      <Link href={PUBLIC_COLLECTION_PATH(collection.slug)} prefetch={false} className={styles.hero}>
        <CollectionCover
          title={collection.title}
          url={collection.cover_url}
          className={styles.hero_cover}
        />
        <span className={styles.hero_shade} aria-hidden />
        <span className={styles.hero_text}>
          <span className={styles.flag}>{flag}</span>
          <h2 id={heading_id} className={styles.hero_title}>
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
                prefetch={false}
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
    </>
  );
}
