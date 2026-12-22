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
 * Büyük ürün kartı (DESIGN.md · Vitrin kartı): kapak görseli, kategori, ad, özet ve ikonlu alt
 * satır. Vitrinin ilk sayfasında listenin başındaki ürünler bu kartla açılır. Kartın tamamı tek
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
  /** İkon (T-156): ürün logosu. Verilmezse ya da `null` ise ikon kapaktan çizilir. */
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
      aria-label={`${product.name} ürününü incele`}
    >
      <span className={styles.frame}>
        {coverUrl ? (
          <CoverImage src={coverUrl} className={styles.media} fallback={placeholder} />
        ) : (
          placeholder
        )}
      </span>
      <span className={styles.text}>
        {product.category ? <span className={styles.category}>{product.category}</span> : null}
        <span className={styles.name}>{product.name}</span>
        <span className={styles.summary}>{product.summary}</span>
      </span>
      <span className={styles.footer}>
        <AppIcon
          name={product.name}
          coverUrl={iconUrl ?? coverUrl}
          size="sm"
          transitionName={morph ? `icon-${product.slug}` : undefined}
        />
        <span className={styles.footer_text}>
          {product.maturity ? MATURITY_LABELS[product.maturity] : product.category}
        </span>
        <span className={styles.get} aria-hidden>
          İncele
        </span>
      </span>
    </Link>
  );
}
