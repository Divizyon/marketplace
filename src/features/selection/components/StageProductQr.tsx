import type { StageLink } from "../queries";
import styles from "./StageProductQr.module.css";

/**
 * Sahnedeki QR ve kısa bağlantı (AC-4.3.1-01). QR SVG'si sunucuda bizim ürettiğimiz işaretlemedir
 * (shared/qr); kullanıcı girdisi içermez. QR ekran yüksekliğinin en az %25'i kadardır.
 */
export function StageProductQr({ link, label }: { link: StageLink; label: string }) {
  return (
    <figure className={styles.qr}>
      <div
        role="img"
        aria-label={label}
        className={styles.code}
        dangerouslySetInnerHTML={{ __html: link.qr_svg }}
      />
      <figcaption className={styles.link}>{link.display}</figcaption>
    </figure>
  );
}
