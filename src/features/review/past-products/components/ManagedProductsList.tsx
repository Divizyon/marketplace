import Link from "next/link";
import { PRODUCT_STATUS_LABELS } from "@/shared/product-status";
import { buttonClass } from "@/shared/ui/Button";
import badge from "@/shared/ui/badge.module.css";
import { ShowMore } from "@/shared/ui/ShowMore";
import table from "@/shared/ui/table.module.css";
import type { ManagedProductRow } from "../types";
import styles from "./PastDraftsTable.module.css";

/**
 * Program Ekibi "Yönettiğim Ürünler" tablosu (T-088 · AC-6.2.1-01/02):
 * Pasif ekipli ve geçmiş dönem ürünlerini listeler; düzenleme ve hesapsız üye ekranlarına bağlar.
 */
export function ManagedProductsList({ products }: { products: ManagedProductRow[] }) {
  return (
    <div className={`${table.wrap} ${styles.wrap}`}>
      <table className={`${table.table} ${styles.table}`}>
        <caption className="visually_hidden">Yönettiğim Ürünler</caption>
        <thead>
          <tr>
            <th scope="col">Ürün</th>
            <th scope="col">Durum</th>
            <th scope="col">Dönem</th>
            <th scope="col">Ekip</th>
            <th scope="col">
              <span className="visually_hidden">İşlemler</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <ShowMore as="tr" colSpan={5} noun="ürün">
            {products.map((product) => (
              <tr key={`${product.id}:${product.updated_at}`}>
                <th scope="row" className={styles.name_cell}>
                  <span className={styles.name}>
                    <span>{product.name}</span>
                  </span>
                </th>
                <td data-label="Durum">
                  <span
                    className={
                      product.status === "published"
                        ? `${badge.badge} ${badge.accent}`
                        : product.status === "unpublished"
                          ? `${badge.badge} ${badge.danger}`
                          : badge.badge
                    }
                  >
                    {PRODUCT_STATUS_LABELS[product.status]}
                  </span>
                </td>
                <td data-label="Dönem">
                  <div className={styles.period}>
                    {product.period_name ?? "—"}
                    {product.is_past_period ? (
                      <span className={badge.badge}>Geçmiş dönem</span>
                    ) : null}
                  </div>
                </td>
                <td data-label="Ekip">
                  {product.team_name ? (
                    <span className={styles.name}>
                      <span>{product.team_name}</span>
                      {product.team_is_active === false ? (
                        <span className={badge.badge}>Pasif</span>
                      ) : null}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td>
                  <div className={styles.actions}>
                    <Link
                      href={`/review/past-products/${product.id}`}
                      className={buttonClass({ variant: "secondary", compact: true })}
                    >
                      Yönet
                    </Link>
                    <Link
                      href={`/review/past-products/${product.id}/guests`}
                      className={buttonClass({ variant: "text", compact: true })}
                    >
                      Hesapsız üyeler
                    </Link>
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
