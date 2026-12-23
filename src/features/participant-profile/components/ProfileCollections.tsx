import Link from "next/link";
import { initialOf, toneOf } from "@/shared/ui/CategoryGlyph";
import tone from "@/shared/ui/tone.module.css";
import type { ProfileCollection } from "../collections";
import styles from "./ProfileCollections.module.css";

/**
 * "Koleksiyonlar" sekmesi (T-194): koleksiyon sayfasındaki 3:4 afiş görünümü ve altında kişinin o
 * koleksiyondaki ürünleri. `features/collection` buradan içe aktarılamadığı için afiş ayrı yazıldı.
 */
export function ProfileCollections({ collections }: { collections: readonly ProfileCollection[] }) {
  return (
    <section aria-labelledby="profile-collections-title" className={styles.section}>
      <h2 id="profile-collections-title">Ürünlerinin yer aldığı koleksiyonlar</h2>
      <ul className={styles.grid}>
        {collections.map((collection) => (
          <li key={collection.id}>
            <Link
              href={`/collections/${collection.slug}`}
              prefetch={false}
              className={styles.poster}
            >
              {collection.cover_url ? (
                // İmzalı adres kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={collection.cover_url} alt="" loading="lazy" className={styles.cover} />
              ) : (
                <span
                  aria-hidden
                  data-tone={toneOf(collection.title)}
                  className={`${styles.cover} ${tone.tone}`}
                >
                  {initialOf(collection.title)}
                </span>
              )}
              <span className={styles.shade} aria-hidden />
              <span className={styles.body}>
                <h3 className={styles.title}>{collection.title}</h3>
                <span className={styles.count}>{collection.product_count} ürün</span>
              </span>
            </Link>
            <p className={styles.own}>
              <span className={styles.own_label}>Bu koleksiyondaki ürünleri</span>
              {collection.product_names.join(", ")}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
