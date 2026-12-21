import Link from "next/link";
import { formatDate } from "@/shared/format";
import { buttonClass } from "@/shared/ui/Button";
import badge from "@/shared/ui/badge.module.css";
import { ShowMore } from "@/shared/ui/ShowMore";
import table from "@/shared/ui/table.module.css";
import ui from "@/shared/ui/layout.module.css";
import {
  SELECTION_LIST_PATH,
  selectionPageHref,
  withoutAllSelectionFilters,
  type SelectionListQuery,
} from "../list";
import { SELECTION_STATUS_LABELS, selectionPath, type SelectionListItem } from "../types";
import { unpublishedProductsText } from "../warnings";
import styles from "./SelectionList.module.css";

type Props = {
  /** Sunucudan gelen sayfa: etkinlik tarihine göre yeniden eskiye (`list_selections` sırası). */
  items: readonly SelectionListItem[];
  query: SelectionListQuery;
  /** Durum, tarih ya da arama seçili mi (boş sonuç mesajını belirler). */
  filtered: boolean;
};

export const NO_SELECTIONS_MESSAGE = "Henüz seçki yok. İlk seçkini oluştur.";
export const NO_SELECTIONS_ARCHIVE_HINT = "Arşivdeki seçkiler için “Arşiv” durumunu seç.";
export const NO_MATCH_MESSAGE = "Bu filtrelere uyan seçki yok. Filtreleri temizleyip tekrar dene.";
export const EMPTY_PAGE_MESSAGE = "Bu sayfada seçki yok.";

/**
 * Seçki listesi (T-067 · AC-4.1.4-01, -03). Saf bileşen: veri çekmez; sıra ve sayfalama sunucudadır.
 * Başlık T-066 detay ekranına gider. Vitrinden kalkmış ürünü olan seçkide T-066 ile aynı
 * "yayında değil" uyarısı hata rozetiyle gösterilir. Sonuç yoksa durumuna uygun tek cümle ve eylem.
 */
export function SelectionList({ items, query, filtered }: Props) {
  if (items.length === 0) return <EmptyState query={query} filtered={filtered} />;

  return (
    <div className={table.wrap}>
      <table className={table.table}>
        <caption className="visually_hidden">
          Seçkiler, etkinlik tarihine göre yeniden eskiye
        </caption>
        <thead>
          <tr>
            <th scope="col">Başlık</th>
            <th scope="col">Etkinlik tarihi</th>
            <th scope="col">Durum</th>
            <th scope="col">Ürün sayısı</th>
            <th scope="col">Son güncellenme</th>
          </tr>
        </thead>
        <tbody>
          <ShowMore as="tr" colSpan={5} noun="seçki">
            {items.map((item) => (
              <tr key={item.id} data-testid={`selection-row-${item.id}`}>
                <td>
                  <div className={styles.title_cell}>
                    <Link href={selectionPath(item.id)} className={styles.title_link}>
                      {item.title}
                    </Link>
                    {item.unpublished_count > 0 ? (
                      <ul className={badge.badges}>
                        <li
                          className={`${badge.badge} ${badge.danger}`}
                          data-testid={`selection-unpublished-${item.id}`}
                        >
                          {unpublishedProductsText(item.unpublished_count)}
                        </li>
                      </ul>
                    ) : null}
                  </div>
                </td>
                <td className={styles.nowrap}>{formatDate(item.event_date)}</td>
                <td>
                  <span className={badge.badge}>{SELECTION_STATUS_LABELS[item.status]}</span>
                </td>
                <td>{item.product_count}</td>
                <td className={styles.nowrap}>{formatDate(item.updated_at)}</td>
              </tr>
            ))}
          </ShowMore>
        </tbody>
      </table>
    </div>
  );
}

function EmptyState({ query, filtered }: { query: SelectionListQuery; filtered: boolean }) {
  // Sayfa adresi elle büyütülmüşse: önceki sayfalarda sonuç olabilir.
  if (query.page > 1) {
    return (
      <div className={styles.empty} role="status">
        <p className={ui.muted}>{EMPTY_PAGE_MESSAGE}</p>
        <Link href={selectionPageHref(query, 1)} className={buttonClass({ variant: "text" })}>
          İlk sayfaya dön
        </Link>
      </div>
    );
  }

  if (filtered) {
    return (
      <div className={styles.empty} role="status">
        <p className={ui.muted}>{NO_MATCH_MESSAGE}</p>
        <Link href={withoutAllSelectionFilters()} className={buttonClass({ variant: "text" })}>
          Filtreleri temizle
        </Link>
      </div>
    );
  }

  return (
    <div className={styles.empty} role="status">
      <p className={ui.muted}>
        {NO_SELECTIONS_MESSAGE} {NO_SELECTIONS_ARCHIVE_HINT}
      </p>
      <Link href={`${SELECTION_LIST_PATH}/new`} className={buttonClass({ variant: "text" })}>
        Yeni seçki
      </Link>
    </div>
  );
}
