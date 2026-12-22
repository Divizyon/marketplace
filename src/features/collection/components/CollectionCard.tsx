import Link from "next/link";
import { initialOf, toneOf } from "@/shared/ui/CategoryGlyph";
import tone from "@/shared/ui/tone.module.css";
import type { CountedCollection } from "../discovery-queries";
import { PUBLIC_COLLECTION_PATH } from "../paths";
import styles from "./CollectionCard.module.css";
import { CollectionCardCover } from "./CollectionCardCover";
import theme from "./CollectionTheme.module.css";

/**
 * Koleksiyon kapağı (AC-8.1.1-01). Kapak yoksa ya da imzalanamadıysa koleksiyona özgü tonda büyük
 * baş harf çizilir. Kapak süstür: başlık hemen yanında yazdığı için `alt` boştur.
 */
export function CollectionCover({
  title,
  url,
  className,
}: {
  title: string;
  url: string | null;
  className?: string;
}) {
  const classes = [styles.cover, className].filter(Boolean).join(" ");
  if (url) {
    // İmzalı adres kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" loading="lazy" className={`${classes} ${styles.image}`} />;
  }
  return (
    <div aria-hidden="true" data-tone={toneOf(title)} className={`${classes} ${tone.tone}`}>
      {initialOf(title)}
    </div>
  );
}

/**
 * Koleksiyon afişi (AC-8.2.2-02): dikey kart, kapak tüm yüzeyde, başlık ve ürün sayısı altta
 * okunurluk geçişinin üstünde; açık kapakta yazı koyu, geçiş beyazdır. Kartın tamamı bağlantıdır; seçilen renk teması karta uygulanır.
 */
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
      prefetch={false}
      className={
        collection.color_theme ? `${styles.card} ${theme[collection.color_theme]}` : styles.card
      }
    >
      {collection.cover_url ? (
        <CollectionCardCover
          url={collection.cover_url}
          className={`${styles.cover} ${styles.image}`}
        />
      ) : (
        <CollectionCover title={collection.title} url={null} />
      )}
      <span className={styles.shade} aria-hidden />
      <span className={styles.body}>
        <Heading className={styles.title}>{collection.title}</Heading>
        {collection.product_count === null ? null : (
          <span className={styles.count}>{collection.product_count} ürün</span>
        )}
      </span>
    </Link>
  );
}
