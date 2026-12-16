import Link from "next/link";
import type { CountedCollection } from "../discovery-queries";
import { PUBLIC_COLLECTION_PATH } from "../paths";
import styles from "./CollectionCard.module.css";
import theme from "./CollectionTheme.module.css";

/**
 * Koleksiyon kapağı: ürün kartındaki yer tutucu (desen ve ilk harf). Gerçek kapak henüz çizilmez:
 * `cover_path` dosyasını ziyaretçinin okuyabileceği Storage kuralı yok (divizyon-veri migration'ı).
 */
export function CollectionCover({ title, large = false }: { title: string; large?: boolean }) {
  return (
    <div aria-hidden="true" className={large ? `${styles.cover} ${styles.large}` : styles.cover}>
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
      <CollectionCover title={collection.title} />
      <div className={styles.body}>
        <Heading className={styles.title}>{collection.title}</Heading>
        {collection.product_count === null ? null : (
          <p className={styles.count}>{collection.product_count} ürün</p>
        )}
      </div>
    </Link>
  );
}
