import { formatActorName } from "@/shared/activity-log/actor";
import ui from "@/shared/ui/layout.module.css";
import table from "@/shared/ui/table.module.css";
import type { DeletedDraftEntry } from "../deleted-drafts-queries";

const dateTimeFormatter = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});

function formatDeletedAt(isoUtc: string): string {
  return dateTimeFormatter.format(new Date(isoUtc));
}

/**
 * Ürünlerim sayfasında yalnız ekibin gördüğü "Silinen taslaklar" bölümü (AC-1.1.4-05, CU-z8r3fed2vj).
 * Saf sunum bileşenidir; veriyi props olarak alır. Silinen taslak yoksa hiç görünmez (Seçenek A).
 */
export function DeletedDraftsSection({ entries }: { entries: DeletedDraftEntry[] }) {
  if (entries.length === 0) return null;

  return (
    <section className={ui.box} aria-labelledby="deleted-drafts-title">
      <div className={ui.stack}>
        <h2 id="deleted-drafts-title">Silinen taslaklar</h2>
        <p className={`${ui.small} ${ui.muted}`}>
          Ekibinizde silinen taslakların kaydı değiştirilemez ve geri alınamaz.
        </p>
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Ürün</th>
                <th scope="col">Silen</th>
                <th scope="col">Tarih</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.product_id}>
                  <td>{entry.product_name?.trim() ? entry.product_name : "(Adsız taslak)"}</td>
                  <td>{formatActorName(entry.deleted_by_name, entry.deleted_by_is_masked)}</td>
                  <td>
                    <time dateTime={entry.deleted_at}>{formatDeletedAt(entry.deleted_at)}</time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
