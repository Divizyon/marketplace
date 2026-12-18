import layout from "@/shared/ui/layout.module.css";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import table from "@/shared/ui/table.module.css";
import {
  get_selection_activity,
  SELECTION_ACTIVITY_LIMIT,
  type SelectionActivity,
} from "../activity";
import styles from "./SelectionActivityLog.module.css";

/** Zamanlar UTC saklanır, Europe/Istanbul gösterilir; geçmişte saat de gerekir. */
const date_time = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});

export const EMPTY_ACTIVITY_TEXT = "Bu seçkide henüz işlem kaydı yok.";

/** İşlem geçmişi tablosu: işlem, değişiklik, kişi, tarih; en yeni üstte. */
export function SelectionActivityTable({ activity }: { activity: SelectionActivity }) {
  return (
    <section aria-labelledby="selection-activity" className={layout.stack}>
      <h2 id="selection-activity" className={styles.title}>
        İşlem geçmişi
      </h2>
      {activity.entries.length === 0 ? (
        <p className={layout.muted}>{EMPTY_ACTIVITY_TEXT}</p>
      ) : (
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">İşlem</th>
                <th scope="col">Değişiklik</th>
                <th scope="col">Kişi</th>
                <th scope="col">Tarih</th>
              </tr>
            </thead>
            <tbody>
              {activity.entries.map((entry) => (
                <tr key={entry.id}>
                  <td>{entry.action_label}</td>
                  <td className={entry.detail ? undefined : layout.muted}>{entry.detail ?? "—"}</td>
                  <td className={entry.actor_name ? undefined : layout.muted}>
                    {entry.actor_name ?? "Bilinmiyor"}
                  </td>
                  <td className={styles.date}>
                    <time dateTime={entry.created_at}>
                      {date_time.format(new Date(entry.created_at))}
                    </time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {activity.truncated ? (
        <p className={`${layout.small} ${layout.muted}`}>
          Son {SELECTION_ACTIVITY_LIMIT} işlem gösteriliyor.
        </p>
      ) : null}
    </section>
  );
}

/**
 * Seçki detayındaki işlem geçmişi (T-068 · AC-4.1.5-05). Sunucu bileşeni; yalnızca Program Ekibi
 * ekranında, `<Suspense>` içinde kullanılır. Ziyaretçiye dönmez.
 */
export async function SelectionActivityLog({ selection_id }: { selection_id: string }) {
  const result = await get_selection_activity(selection_id);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  return <SelectionActivityTable activity={result.data} />;
}
