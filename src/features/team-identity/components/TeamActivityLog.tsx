import type { Result } from "@/shared/result";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import layout from "@/shared/ui/layout.module.css";
import table from "@/shared/ui/table.module.css";
import type { TeamActivity } from "../types";

/** Zamanlar UTC saklanır, Europe/Istanbul gösterilir (ADR v8 §2). */
const date_time = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});

/** Ekip kimliği değişiklikleri: ne, kim, ne zaman (AC-7.3.2-04). Ziyaretçiye hiç dönmez. */
export function TeamActivityLog({ result }: { result: Result<TeamActivity[]> }) {
  return (
    <section aria-labelledby="team-activity-title" className={layout.stack}>
      <h2 id="team-activity-title">İşlem geçmişi</h2>
      {!result.ok ? (
        <ErrorMessage message={result.error} />
      ) : result.data.length === 0 ? (
        <p className={layout.muted}>Henüz değişiklik yok.</p>
      ) : (
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">İşlem</th>
                <th scope="col">Kim</th>
                <th scope="col">Ne zaman</th>
              </tr>
            </thead>
            <tbody>
              {result.data.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    {entry.label}
                    {entry.reason ? (
                      <p className={`${layout.small} ${layout.muted}`}>Gerekçe: {entry.reason}</p>
                    ) : null}
                  </td>
                  <td>
                    {entry.by_program_team
                      ? `${entry.actor_name} (Program Ekibi)`
                      : entry.actor_name}
                  </td>
                  <td>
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
    </section>
  );
}
