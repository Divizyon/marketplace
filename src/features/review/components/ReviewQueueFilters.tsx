import Link from "next/link";
import { hasActiveReviewFilters } from "../queue-schemas";
import {
  REVIEW_QUEUE_STATUS_LABELS,
  type ReviewQueueFilter,
  type ReviewQueueOwnerOption,
  type ReviewQueueSourceOption,
} from "../queue-types";

type ReviewQueueFiltersProps = {
  filter: ReviewQueueFilter;
  sources: ReviewQueueSourceOption[];
  owners: ReviewQueueOwnerOption[];
};

const STATUS_OPTIONS = Object.entries(REVIEW_QUEUE_STATUS_LABELS) as [
  keyof typeof REVIEW_QUEUE_STATUS_LABELS,
  string,
][];

/**
 * İnceleme kuyruğu filtre formu (AC-2.1.1-04).
 * Filtre değerleri GET formu ile sayfa adresinde (URL query params) tutulur.
 *
 * - Ürün Sahibi filtresi (`owner=<user_id>`): AC'deki "ekibe göre" filtresi Ürün Sahibi'ne göre
 *   çalışır (PO kararı 7 Ara). Seçenekler kuyruktaki ürünlerin sahiplerinden gelir.
 * - Sprint filtresi: Sprint alanı şemaya eklenene kadar gizli (PO kararı 7 Ara; T-013, T-018,
 *   T-019 için aynı). AC'den çıkarılmadı.
 */
export function ReviewQueueFilters({ filter, sources, owners }: ReviewQueueFiltersProps) {
  const formKey = `${filter.status ?? ""}|${filter.source ?? ""}|${filter.owner ?? ""}`;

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

      <div className="field">
        <label htmlFor="review-filter-owner">Ürün Sahibi</label>
        <select id="review-filter-owner" name="owner" defaultValue={filter.owner ?? ""}>
          <option value="">Tümü</option>
          {owners.map((owner) => (
            <option key={owner.userId} value={owner.userId}>
              {owner.label}
            </option>
          ))}
        </select>
      </div>

      {/* Sprint alanı şemaya eklenene kadar gizli (PO kararı 7 Ara; T-013, T-018, T-019 için aynı). AC'den çıkarılmadı. */}

      <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
        <button type="submit">Filtrele</button>
        {hasActiveReviewFilters(filter) ? <Link href="/review">Temizle</Link> : null}
      </div>
    </form>
  );
}
