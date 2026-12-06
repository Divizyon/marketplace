import Link from "next/link";
import { formatDate } from "@/shared/format";
import { MATURITY_LABELS, PRODUCT_STATUS_LABELS } from "@/shared/product-status";
import { getReviewItemHref } from "../queue";
import type { ReviewQueueItem } from "../types";

type ReviewQueueTableProps = {
  items: ReviewQueueItem[];
};

const cellStyle = {
  padding: "0.75rem 0.5rem",
  borderBottom: "1px solid var(--border)",
  textAlign: "left" as const,
  verticalAlign: "top" as const,
};

/**
 * İnceleme kuyruğu tablosu (AC-2.1.1-03, AC-2.1.1-04).
 *
 * VARSAYIM (T-018 · AC-2.1.1-03):
 * - "Başvuran ekip" sütunu: PO kararı beklendiği için geçici olarak Ürün Sahibi gösterilir.
 * - "Sprint" sütunu: `products.sprint_id` henüz olmadığı için gizlidir; AC'den çıkarılmadı.
 */
export function ReviewQueueTable({ items }: ReviewQueueTableProps) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <th scope="col" style={cellStyle}>
              Ürün adı
            </th>
            <th scope="col" style={cellStyle}>
              Başvuran ekip (Ürün Sahibi)
            </th>
            <th scope="col" style={cellStyle}>
              Gönderim tarihi
            </th>
            <th scope="col" style={cellStyle}>
              Olgunluk
            </th>
            <th scope="col" style={cellStyle}>
              Kaynak
            </th>
            {/* VARSAYIM (T-018 · AC-2.1.1-03): Sprint sütunu `products.sprint_id` henüz olmadığı için gizli; AC'den çıkarılmadı. */}
            <th scope="col" style={cellStyle}>
              Kayıt durumu
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.key}>
              <td style={cellStyle}>
                <Link href={getReviewItemHref(item)}>{item.name}</Link>
              </td>
              <td style={cellStyle}>{item.applicantName ?? "—"}</td>
              <td style={cellStyle}>
                <time dateTime={item.submittedAt}>{formatDate(item.submittedAt)}</time>
              </td>
              <td style={cellStyle}>
                {item.maturity ? (
                  <span className="badge">{MATURITY_LABELS[item.maturity]}</span>
                ) : (
                  "—"
                )}
              </td>
              <td style={cellStyle}>{item.sourceLabel ?? "—"}</td>
              <td style={cellStyle}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.375rem" }}>
                  <span className="badge">{PRODUCT_STATUS_LABELS[item.productStatus]}</span>
                  {item.kind === "revision" ? (
                    <span className="badge">Güncelleme incelemede</span>
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
