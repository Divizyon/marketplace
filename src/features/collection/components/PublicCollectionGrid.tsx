import Link from "next/link";
import type { CSSProperties } from "react";
import { ProductCard, productCardOverlayClass } from "@/shared/product-card/ProductCard";
import badge from "@/shared/ui/badge.module.css";
import { buttonClass } from "@/shared/ui/Button";
import layout from "@/shared/ui/layout.module.css";
import { EMPTY_COLLECTION_QUERY, collection_href, has_filters } from "../public-filters";
import type { PublicCollectionPage } from "../public-types";
import styles from "./PublicCollectionGrid.module.css";

type Props = { slug: string; page: PublicCollectionPage };

/**
 * Koleksiyonun ürünleri, koleksiyon sırasıyla. Ortak kart değişmez: "Arşiv" rozeti ve küratör notu
 * kartın altındadır. Sayfa bağlantıları düz `<a href>`dir, betik kapalıyken de çalışır.
 */
export function PublicCollectionGrid({ slug, page }: Props) {
  const { query, products, page_count } = page;
  const page_href = (number: number) => collection_href(slug, { ...query, page: number });

  if (products.length === 0) return <EmptyGrid slug={slug} page={page} />;

  return (
    <div className={layout.stack}>
      <ul className={styles.grid}>
        {products.map(({ cover_url, curator_note, archived, ...product }, index) => (
          <li
            key={product.id}
            className={styles.item}
            style={{ "--i": Math.min(index, 8) } as CSSProperties}
          >
            <ProductCard
              product={{ ...product, coverUrl: cover_url }}
              overlay={
                <Link
                  href={`/showcase/${product.slug}`}
                  className={productCardOverlayClass}
                  aria-label={`${product.name} ürününü incele`}
                />
              }
            />
            {archived ? (
              <p className={`${badge.badges} ${styles.extra}`}>
                <span className={badge.badge}>Arşiv</span>
              </p>
            ) : null}
            {curator_note ? (
              <p className={styles.note}>
                <strong>Küratörün notu:</strong> {curator_note}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
      {page_count > 1 ? (
        <nav aria-label="Sayfalama" className={styles.pages}>
          {query.page > 1 ? (
            <Link
              href={page_href(query.page - 1)}
              rel="prev"
              className={buttonClass({ variant: "secondary" })}
            >
              Önceki
            </Link>
          ) : null}
          <span className={styles.page_number} aria-current="page">
            {`Sayfa ${query.page} / ${page_count}`}
          </span>
          {query.page < page_count ? (
            <Link
              href={page_href(query.page + 1)}
              rel="next"
              className={buttonClass({ variant: "secondary" })}
            >
              Sonraki
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}

/** Sonuçların ötesindeki sayfa 404 değildir; ilk sayfaya bağlantı verilir. */
function EmptyGrid({ slug, page: { query, matched } }: Props) {
  let message = "Bu koleksiyonda şu an ürün yok.";
  let link = { href: "/", label: "Vitrine dön" };
  if (matched > 0) {
    message = "Bu sayfada ürün yok.";
    link = { href: collection_href(slug, { ...query, page: 1 }), label: "İlk sayfaya dön" };
  } else if (query.q || has_filters(query)) {
    message = "Bu koleksiyonda arama ve filtrelerine uyan ürün yok.";
    link = {
      href: collection_href(slug, EMPTY_COLLECTION_QUERY),
      label: "Arama ve filtreleri temizle",
    };
  }
  return (
    <div className={layout.stack}>
      <p className={layout.muted} role="status">
        {message}
      </p>
      <div>
        <Link href={link.href} scroll={false} className={buttonClass({ variant: "text" })}>
          {link.label}
        </Link>
      </div>
    </div>
  );
}
