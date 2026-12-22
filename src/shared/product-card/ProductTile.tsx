import Link from "next/link";
import { AppIcon } from "./AppIcon";
import { CoverImage } from "./CoverImage";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import { initialOf, toneOf } from "@/shared/ui/CategoryGlyph";
import tone from "@/shared/ui/tone.module.css";
import styles from "./ProductTile.module.css";

/** Büyük kartta gösterilen herkese açık ürün alanları. */
export type ProductTileData = {
  slug: string;
  name: string;
  summary: string;
  category: string;
  maturity: Maturity | null;
};

/**
 * Büyük ürün kartı (DESIGN.md · Büyük kart): kapak görseli, logosu varsa kapağın alt kenarına binen
 * ikon, kategori, ad, özet; alt satırda olgunluk rozeti ve "İncele". Vitrinin ilk sayfasında listenin başındaki ürünler bu kartla açılır. Kartın tamamı tek
 * bağlantıdır; ikon ürün sayfasındaki ikona dönüşür (`morph={false}`: aynı ürün sayfada başka yerde
 * de varsa geçiş adı yalnız birinde olabilir).
 */
export function ProductTile({
  product,
  coverUrl,
  iconUrl,
  morph = true,
}: {
  product: ProductTileData;
  coverUrl?: string | null;
  /** İkon (T-156): ürün logosu. Yoksa ya da kapağın kendisiyse ikon çizilmez. */
  iconUrl?: string | null;
  morph?: boolean;
}) {
  const placeholder = (
    <span
      aria-hidden
      data-tone={toneOf(product.name)}
      className={`${styles.media} ${styles.placeholder} ${tone.tone}`}
    >
      {initialOf(product.name)}
    </span>
  );
  return (
    <Link
      href={`/showcase/${product.slug}`}
      prefetch={false}
      className={styles.tile}
      data-product-tile=""
      aria-label={`${product.name} ürününü incele`}
    >
      <span className={styles.frame}>
        {coverUrl ? (
          <CoverImage src={coverUrl} className={styles.media} fallback={placeholder} />
        ) : (
          placeholder
        )}
      </span>
      {iconUrl && iconUrl !== coverUrl ? (
        <span className={styles.icon}>
          <AppIcon
            name={product.name}
            coverUrl={iconUrl}
            size="md"
            transitionName={morph ? `icon-${product.slug}` : undefined}
          />
        </span>
      ) : null}
      <span className={styles.text}>
        {product.category ? <span className={styles.category}>{product.category}</span> : null}
        <span className={styles.name}>{product.name}</span>
        <span className={styles.summary}>{product.summary}</span>
      </span>
      <span className={styles.footer}>
        {product.maturity ? (
          <span className={styles.maturity}>{MATURITY_LABELS[product.maturity]}</span>
        ) : null}
        <span className={styles.get} aria-hidden>
          İncele
        </span>
      </span>
    </Link>
  );
}
