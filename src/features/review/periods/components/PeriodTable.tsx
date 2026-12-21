import { formatDate } from "@/shared/format";
import badge from "@/shared/ui/badge.module.css";
import { ShowMore } from "@/shared/ui/ShowMore";
import table from "@/shared/ui/table.module.css";
import { deletePeriodAction, updatePeriodAction } from "../actions";
import type { ReviewPeriod } from "../types";
import { DeletePeriodDialog } from "./DeletePeriodDialog";
import { EditPeriodDialog } from "./EditPeriodDialog";
import styles from "./PeriodTable.module.css";

/**
 * Dönem listesi: en yeni başlangıç üstte. Bugünü içeren dönem "Güncel Dönem" rozetiyle işaretlenir.
 * Tarihler `date` (gün); `formatDate` UTC gece yarısını İstanbul'da aynı güne çevirir.
 */
export function PeriodTable({ periods }: { periods: ReviewPeriod[] }) {
  return (
    <div className={table.wrap}>
      <table className={table.table}>
        <caption className="visually_hidden">Tanımlı dönemler</caption>
        <thead>
          <tr>
            <th scope="col">Dönem</th>
            <th scope="col">Başlangıç</th>
            <th scope="col">Bitiş</th>
            <th scope="col">Ürün sayısı</th>
            <th scope="col">
              <span className="visually_hidden">İşlemler</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <ShowMore as="tr" colSpan={5} noun="dönem">
            {periods.map((period) => (
              <tr key={`${period.id}:${period.updated_at}`}>
                <th scope="row" className={styles.name}>
                  <span>{period.name}</span>
                  {period.is_current ? (
                    <span className={`${badge.badge} ${badge.accent}`}>Güncel Dönem</span>
                  ) : null}
                </th>
                <td>{formatDate(period.starts_on)}</td>
                <td>{formatDate(period.ends_on)}</td>
                <td>{period.product_count}</td>
                <td>
                  <div className={styles.actions}>
                    <EditPeriodDialog
                      period_id={period.id}
                      initial={{
                        name: period.name,
                        starts_on: period.starts_on,
                        ends_on: period.ends_on,
                      }}
                      action={updatePeriodAction.bind(null, period.id, period.updated_at)}
                    />
                    <DeletePeriodDialog
                      period_name={period.name}
                      product_count={period.product_count}
                      action={deletePeriodAction.bind(null, period.id, period.updated_at)}
                    />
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
