import Link from "next/link";
import type { CountedCollection } from "../discovery-queries";
import { PUBLIC_COLLECTION_PATH } from "../paths";
import styles from "./CollectionCard.module.css";
import theme from "./CollectionTheme.module.css";

/**
 * Koleksiyon kapağı (AC-8.1.1-01). Kapak yoksa ya da imzalanamadıysa ürün kartındaki yer tutucu
 * (desen ve ilk harf) çizilir. Kapak süstür: başlık hemen yanında yazdığı için `alt` boştur.
 */
export function CollectionCover({
  title,
  url,
  large = false,
}: {
  title: string;
  url: string | null;
  large?: boolean;
}) {
  const className = large ? `${styles.cover} ${styles.large}` : styles.cover;
  if (url) {
    // İmzalı adres kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className={`${className} ${styles.image}`} />;
  }
  return (
    <div aria-hidden="true" className={className}>
      {title.trim().charAt(0).toLocaleUpperCase("tr-TR")}
    </div>
  );
}

/** Koleksiyon kartı (AC-8.2.2-02): kapak, başlık, ürün sayısı. Kartın tamamı bağlantıdır. */
export function CollectionCard({
  collection,
  heading: Heading,
}: {
  collection: CountedCollection;
  /** Sayfanın başlık sırasına göre. */
  heading: "h2" | "h3";
}) {
  return (
    <Link
      href={PUBLIC_COLLECTION_PATH(collection.slug)}
      className={
        collection.color_theme ? `${styles.card} ${theme[collection.color_theme]}` : styles.card
      }
    >
      <CollectionCover title={collection.title} url={collection.cover_url} />
      <div className={styles.body}>
        <Heading className={styles.title}>{collection.title}</Heading>
        {collection.product_count === null ? null : (
          <p className={styles.count}>{collection.product_count} ürün</p>
        )}
      </div>
    </Link>
  );
}
