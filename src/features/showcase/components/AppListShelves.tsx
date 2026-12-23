import type { CSSProperties } from "react";
import { ProductTile } from "@/shared/product-card/ProductTile";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { WheelStrip } from "@/shared/ui/WheelStrip";
import { APP_LISTS } from "../app-lists";
import { chartCovers, loadCatalog, type CatalogProduct } from "../catalog";
import { withLogoIcons } from "../queries";
import { ProductPeek } from "./ProductPeek";
import shelf from "./PersonalShelves.module.css";
import styles from "./AppListShelves.module.css";

/**
 * Listeler sayfası (DESIGN.md · Listeler): elle seçilmiş her liste, vitrindeki "Yeni çıkanlar" gibi
 * çerçeveli bir raftır. Sığmayan ürünler yana kayar.
 */
export async function AppListShelves() {
  const catalog = await loadCatalog();
  if (!catalog.ok) return <ErrorMessage message={catalog.error} />;
  const by_slug = new Map(catalog.data.products.map((product) => [product.slug, product]));
  // Aynı ürün iki listede olabilir; ikonun geçiş adı sayfada tekil olmalı, ilk listede kalır.
  const claimed = new Set<string>();
  const lists = APP_LISTS.map((list) => ({
    ...list,
    products: list.products
      .map((slug) => by_slug.get(slug))
      .filter((product): product is CatalogProduct => product !== undefined)
      .map((product) => {
        const morph = !claimed.has(product.id);
        claimed.add(product.id);
        return { product, morph };
      }),
  })).filter((list) => list.products.length > 0);
  if (lists.length === 0) {
    return <p className={styles.empty}>Listelerdeki ürünler şu an vitrinde değil.</p>;
  }
  const covers = await chartCovers(
    lists.flatMap((list) => list.products.map(({ product }) => product)),
  );
  const icons = await withLogoIcons(covers);

  return (
    <div className={styles.lists}>
      {lists.map((list) => (
        <section
          key={list.slug}
          aria-labelledby={list.slug}
          className={`${shelf.shelf} ${styles.panel}`}
        >
          <h2 id={list.slug} className={styles.title}>
            {list.title}
          </h2>
          <WheelStrip className={`${shelf.tiles} ${styles.tiles}`}>
            {list.products.map(({ product, morph }, index) => {
              const cover = covers.get(product.id) ?? null;
              const icon = icons.get(product.id) ?? null;
              return (
                <li key={product.id} style={{ "--i": Math.min(index, 6) } as CSSProperties}>
                  <ProductPeek
                    product={{
                      slug: product.slug,
                      name: product.name,
                      summary: product.summary,
                      category: product.category,
                      maturity: product.maturity,
                      cover,
                      icon,
                      // Okunamayan sayaç 0 gelir; 0 yazılmaz (ChartShelf ile aynı).
                      views: product.views30d || undefined,
                    }}
                  >
                    <ProductTile product={product} coverUrl={cover} iconUrl={icon} morph={morph} />
                  </ProductPeek>
                </li>
              );
            })}
          </WheelStrip>
        </section>
      ))}
    </div>
  );
}
