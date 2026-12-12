import Link from "next/link";
import { buttonClass } from "@/shared/ui/Button";
import { selectionPageHref, type SelectionListQuery } from "../list";
import styles from "./SelectionPagination.module.css";

type Props = {
  query: SelectionListQuery;
  /** Bir fazla istenen satır geldiyse sonraki sayfa vardır (`splitPage`). */
  hasNextPage: boolean;
};

/**
 * Seçki listesinin sayfa gezinmesi (T-067 · AC-4.1.4-01). Vitrindeki Pagination ile aynı davranış:
 * `list_selections` toplam sayı döndürmediği için yalnızca Önceki / Sonraki vardır; bağlantılar
 * filtreleri korur, düz bağlantıdır (geri tuşu önceki sayfaya döner). Tek sayfalık listede çizilmez.
 * Vitrin bileşeni features/showcase'te olduğu için buraya kopyalandı (feature'lar arası import yok).
 */
export function SelectionPagination({ query, hasNextPage }: Props) {
  const previousHref = query.page > 1 ? selectionPageHref(query, query.page - 1) : null;
  const nextHref = hasNextPage ? selectionPageHref(query, query.page + 1) : null;
  if (!previousHref && !nextHref) return null;

  return (
    <nav aria-label="Sayfalama" className={styles.nav}>
      {previousHref ? (
        <Link href={previousHref} rel="prev" className={buttonClass({ variant: "secondary" })}>
          Önceki
        </Link>
      ) : null}{" "}
      <span className={styles.page} aria-current="page">
        Sayfa {query.page}
      </span>{" "}
      {nextHref ? (
        <Link href={nextHref} rel="next" className={buttonClass({ variant: "secondary" })}>
          Sonraki
        </Link>
      ) : null}
    </nav>
  );
}
