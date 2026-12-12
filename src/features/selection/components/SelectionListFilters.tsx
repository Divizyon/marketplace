import { Button } from "@/shared/ui/Button";
import form from "@/shared/ui/form.module.css";
import {
  FROM_PARAM,
  isReversedRange,
  REVERSED_RANGE_ERROR,
  SEARCH_PARAM,
  SELECTION_LIST_PATH,
  SELECTION_SEARCH_MAX_LENGTH,
  SELECTION_STATUSES,
  selectionListHref,
  STATUS_PARAM,
  TO_PARAM,
  type SelectionListQuery,
} from "../list";
import { SELECTION_STATUS_LABELS } from "../types";
import styles from "./SelectionListFilters.module.css";

type Props = { query: SelectionListQuery };

export const ARCHIVE_FILTER_HINT = "Arşivdeki seçkiler yalnızca “Arşiv” seçilince listelenir.";

/**
 * Seçki listesi filtreleri (T-067 · AC-4.1.4-02). İnceleme kuyruğu ve vitrin gibi GET formudur:
 * seçim sayfa adresine yazılır, betik kapalıyken de çalışır, gönderim 1. sayfaya döner. Durum çoklu
 * seçilir; hiçbiri seçili değilse Arşiv hariç hepsi listelenir. Ters tarih aralığı uygulanmaz, uyarı
 * gösterilir. Başlık araması sunucuda PostgreSQL ile yapılır (Türkçe İ/i, I/ı korunur).
 */
export function SelectionListFilters({ query }: Props) {
  const reversed = isReversedRange(query);

  return (
    <form
      // Adres değişince (etiket kaldırma, temizleme) form yeni değerlerle yeniden kurulur.
      key={selectionListHref({ ...query, page: 1 })}
      method="GET"
      action={SELECTION_LIST_PATH}
      role="search"
      aria-label="Seçki filtreleri"
      className={styles.filters}
    >
      <div className={`${form.field} ${styles.search_field}`}>
        <label htmlFor="selection-filter-q">Başlıkta ara</label>
        <input
          id="selection-filter-q"
          name={SEARCH_PARAM}
          type="search"
          defaultValue={query.q}
          maxLength={SELECTION_SEARCH_MAX_LENGTH}
          autoComplete="off"
        />
      </div>

      <fieldset
        className={`${form.field} ${styles.status_field}`}
        aria-describedby="selection-filter-status-help"
      >
        <legend>Durum</legend>
        <div className={form.options}>
          {SELECTION_STATUSES.map((status) => (
            <label key={status} className={form.check}>
              <input
                type="checkbox"
                name={STATUS_PARAM}
                value={status}
                defaultChecked={query.statuses.includes(status)}
              />
              {SELECTION_STATUS_LABELS[status]}
            </label>
          ))}
        </div>
        <p id="selection-filter-status-help" className={form.help}>
          {ARCHIVE_FILTER_HINT}
        </p>
      </fieldset>

      <fieldset
        className={`${form.field} ${styles.range_field}`}
        data-invalid={reversed || undefined}
        aria-describedby={reversed ? "selection-filter-range-error" : undefined}
      >
        <legend>Etkinlik tarihi</legend>
        <div className={styles.range}>
          <div className={form.field}>
            <label htmlFor="selection-filter-from">Başlangıç</label>
            <input
              id="selection-filter-from"
              name={FROM_PARAM}
              type="date"
              defaultValue={query.from ?? ""}
              aria-invalid={reversed || undefined}
            />
          </div>
          <div className={form.field}>
            <label htmlFor="selection-filter-to">Bitiş</label>
            <input
              id="selection-filter-to"
              name={TO_PARAM}
              type="date"
              defaultValue={query.to ?? ""}
              aria-invalid={reversed || undefined}
            />
          </div>
        </div>
        {reversed ? (
          <p id="selection-filter-range-error" className={form.error} role="alert">
            {REVERSED_RANGE_ERROR} Tarih aralığı uygulanmadı.
          </p>
        ) : null}
      </fieldset>

      <div className={form.actions}>
        <Button type="submit" variant="secondary">
          Filtrele
        </Button>
      </div>
    </form>
  );
}
