import { CoverImage } from "@/shared/product-card/CoverImage";
import styles from "./SelectionProductThumb.module.css";

/**
 * Listelerdeki küçük kapak (AC-4.1.2-01). İmzalı URL varsa ortak kart kapağı (`CoverImage`), yoksa
 * kartla aynı yer tutucu: çapraz çizgi deseni ve ürün adının ilk harfi (DESIGN.md · Ürün kartı).
 * Ürün adı yanında yazıldığı için görsel süstür.
 */
export function SelectionProductThumb({
  name,
  coverUrl,
}: {
  name: string;
  coverUrl: string | null;
}) {
  const initial = name.trim().charAt(0).toLocaleUpperCase("tr-TR");
  return (
    <div className={styles.thumb}>
      {coverUrl ? (
        <CoverImage src={coverUrl} initial={initial} />
      ) : (
        <div aria-hidden="true" data-testid="cover-placeholder" className={styles.placeholder}>
          <span className={styles.initial}>{initial}</span>
        </div>
      )}
    </div>
  );
}
