import Link from "next/link";
import { buttonClass } from "@/shared/ui/Button";
import styles from "./pager.module.css";

/** Toplam sayfa sayısı (en az 1). */
export function page_count(total: number, page_size: number) {
  return Math.max(1, Math.ceil(total / page_size));
}

type Props = {
  page: number;
  total: number;
  page_size: number;
  /** Verilen sayfanın adresi; arama ve öteki bölümün sayfası korunur. */
  href: (page: number) => string;
  label: string;
};

/** Önceki / Sonraki sayfalama. Tek sayfaya sığıyorsa çizilmez. */
export function Pager({ page, total, page_size, href, label }: Props) {
  const pages = page_count(total, page_size);
  if (pages <= 1) return null;
  return (
    <nav aria-label={label} className={styles.pager}>
      {page > 1 ? (
        <Link href={href(page - 1)} className={buttonClass({ variant: "secondary" })}>
          Önceki
        </Link>
      ) : (
        <span className={styles.placeholder} aria-hidden="true" />
      )}
      <span className={styles.status} aria-live="polite">
        Sayfa {page} / {pages}
      </span>
      {page < pages ? (
        <Link href={href(page + 1)} className={buttonClass({ variant: "secondary" })}>
          Sonraki
        </Link>
      ) : (
        <span className={styles.placeholder} aria-hidden="true" />
      )}
    </nav>
  );
}
