import Link from "next/link";
import { formatDate } from "@/shared/format";
import { MATURITY_LABELS, PRODUCT_STATUS_LABELS } from "@/shared/product-status";
import badge from "@/shared/ui/badge.module.css";
import { ShowMore } from "@/shared/ui/ShowMore";
import table from "@/shared/ui/table.module.css";
import { getReviewItemHref } from "../queue";
import type { ReviewQueueItem } from "../queue-types";
import { OwnTeamBadge } from "./own_team_notice";
import styles from "./ReviewQueueTable.module.css";

type ReviewQueueTableProps = {
  items: ReviewQueueItem[];
};

/**
 * İnceleme kuyruğu tablosu (AC-2.1.1-03, AC-2.1.1-04).
 *
 * - "Ürün Sahibi" sütunu: AC'deki "başvuran ekip" yerine Ürün Sahibi ad-soyadı gösterilir
 *   (PO kararı 7 Ara).
 * - "Sprint" sütunu (PO kararı 10 Ara): ürünün sprint'i, başlamış sprint listesindeki etiketle;
 *   sprint bilgisi yoksa "—".
 */
export function ReviewQueueTable({ items }: ReviewQueueTableProps) {
  return (
    <div className={table.wrap}>
      <table className={table.table}>
        <thead>
          <tr>
            <th scope="col">Ürün adı</th>
            <th scope="col">Ürün Sahibi</th>
            <th scope="col">Gönderim tarihi</th>
            <th scope="col">Olgunluk</th>
            <th scope="col">Kaynak</th>
            <th scope="col">Sprint</th>
            <th scope="col">Kayıt durumu</th>
          </tr>
        </thead>
        <tbody>
          <ShowMore as="tr" colSpan={7} noun="başvuru">
            {items.map((item) => (
              <tr key={item.key}>
                <td>
                  <Link href={getReviewItemHref(item)} className={styles.name}>
                    {item.name}
                  </Link>
                </td>
                <td>{item.ownerName ?? "—"}</td>
                <td className={styles.nowrap}>
                  <time dateTime={item.submittedAt}>{formatDate(item.submittedAt)}</time>
                </td>
                <td>
                  {item.maturity ? (
                    <span className={badge.badge}>{MATURITY_LABELS[item.maturity]}</span>
                  ) : (
                    "—"
                  )}
                </td>
                <td>{item.sourceLabel ?? "—"}</td>
                <td>{item.sprintLabel ?? "—"}</td>
                <td>
                  <div className={badge.badges}>
                    <span className={badge.badge}>{PRODUCT_STATUS_LABELS[item.productStatus]}</span>
                    {item.isResubmission ? (
                      <span className={`${badge.badge} ${badge.accent}`}>Yeniden gönderim</span>
                    ) : null}
                    {item.kind === "revision" ? (
                      <span className={`${badge.badge} ${badge.accent}`}>
                        Güncelleme incelemede
                      </span>
                    ) : null}
                    {item.isOwnTeam ? <OwnTeamBadge /> : null}
                  </div>
                </td>
              </tr>
            ))}
          </ShowMore>
        </tbody>
      </table>
    </div>
  );
}
