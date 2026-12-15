import Link from "next/link";
import badge from "@/shared/ui/badge.module.css";
import layout from "@/shared/ui/layout.module.css";
import { public_collection_href } from "../discovery-paths";
import { list_product_collections, load_related_products } from "../discovery-queries";
import { CollectionProductCards } from "./CollectionProductCards";
import styles from "./ProductCollections.module.css";

/** Ürün detayında ürünün yayındaki koleksiyonları (AC-8.2.2-03). Koleksiyonu yoksa çizilmez. */
export async function ProductCollectionTags({ product_id }: { product_id: string }) {
  const collections = await list_product_collections(product_id);
  if (collections.length === 0) return null;
  return (
    <ul aria-label="Koleksiyonlar" className={badge.badges}>
      {collections.map(({ id, slug, title }) => (
        <li key={id} className={styles.item}>
          <Link
            href={public_collection_href(slug)}
            className={`${badge.badge} ${styles.tag}`}
            title={title}
          >
            {title}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** "Bu koleksiyondaki diğer ürünler" (AC-8.2.2-03): tek koleksiyondan en fazla 4 ürün. */
export async function RelatedCollectionProducts({ product_id }: { product_id: string }) {
  const related = await load_related_products(product_id);
  if (!related) return null;
  const { collection, products } = related;
  return (
    <section
      aria-labelledby="related-products-title"
      className={`${layout.stack} ${styles.related}`}
    >
      <h2 id="related-products-title">Bu koleksiyondaki diğer ürünler</h2>
      <p className={layout.muted}>
        Koleksiyon: <Link href={public_collection_href(collection.slug)}>{collection.title}</Link>
      </p>
      <CollectionProductCards products={products} />
    </section>
  );
}
