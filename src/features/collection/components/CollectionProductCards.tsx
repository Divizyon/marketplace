import Link from "next/link";
import { ProductCard, productCardOverlayClass } from "@/shared/product-card/ProductCard";
import type { DiscoveryProduct } from "../discovery-queries";
import styles from "./CollectionProductCards.module.css";

/** Koleksiyondan birkaç ürün, vitrinle aynı ürün kartıyla; kartın tamamı ürün sayfasını açar. */
export function CollectionProductCards({ products }: { products: readonly DiscoveryProduct[] }) {
  return (
    <ul className={styles.grid}>
      {products.map((product) => (
        <li key={product.id}>
          <ProductCard
            product={product}
            overlay={
              <Link
                href={`/showcase/${product.slug}`}
                className={productCardOverlayClass}
                aria-label={`${product.name} ürününü incele`}
              />
            }
          />
        </li>
      ))}
    </ul>
  );
}
