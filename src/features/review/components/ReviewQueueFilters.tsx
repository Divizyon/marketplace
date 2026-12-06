import Link from "next/link";
import { hasActiveReviewFilters } from "../schemas";
import {
  REVIEW_QUEUE_STATUS_LABELS,
  type ReviewQueueFilter,
  type ReviewQueueSourceOption,
} from "../types";

type ReviewQueueFiltersProps = {
  filter: ReviewQueueFilter;
  sources: ReviewQueueSourceOption[];
};

const STATUS_OPTIONS = Object.entries(REVIEW_QUEUE_STATUS_LABELS) as [
  keyof typeof REVIEW_QUEUE_STATUS_LABELS,
  string,
][];

/**
 * İnceleme kuyruğu filtre formu (AC-2.1.1-04).
 * Filtre değerleri GET formu ile sayfa adresinde (URL query params) tutulur.
 *
 * VARSAYIM (T-018 · AC-2.1.1-04):
 * - Ekip filtresi: "Başvuran ekip" tanımı PO kararı beklediği için pasif gösterilir.
 * - Sprint filtresi: `products.sprint_id` henüz olmadığı için gizlidir (AC'den çıkarılmadı).
 */
export function ReviewQueueFilters({ filter, sources }: ReviewQueueFiltersProps) {
  const formKey = `${filter.status ?? ""}|${filter.source ?? ""}`;

  return (
    <form
      key={formKey}
      method="GET"
      action="/review"
      aria-label="İnceleme kuyruğu filtreleri"
      style={{ display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "flex-end" }}
    >
      <div className="field">
        <label htmlFor="review-filter-status">Durum</label>
        <select id="review-filter-status" name="status" defaultValue={filter.status ?? ""}>
          <option value="">Tümü</option>
          {STATUS_OPTIONS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="review-filter-source">Kaynak</label>
        <select id="review-filter-source" name="source" defaultValue={filter.source ?? ""}>
          <option value="">Tümü</option>
          {sources.map((source) => (
            <option key={source.code} value={source.code}>
              {source.label}
            </option>
          ))}
        </select>
      </div>

      {/* VARSAYIM (T-018 · AC-2.1.1-04): Ekip filtresi PO kararı bekleniyor; şimdilik pasif. */}
      <div className="field">
        <label htmlFor="review-filter-team">Başvuran ekip</label>
        <select id="review-filter-team" disabled defaultValue="">
          <option value="">PO kararı bekleniyor</option>
        </select>
      </div>

      {/* VARSAYIM (T-018 · AC-2.1.1-04): Sprint filtresi `products.sprint_id` henüz olmadığı için gizli; AC'den çıkarılmadı. */}

      <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
        <button type="submit">Filtrele</button>
        {hasActiveReviewFilters(filter) ? <Link href="/review">Temizle</Link> : null}
      </div>
    </form>
  );
}
