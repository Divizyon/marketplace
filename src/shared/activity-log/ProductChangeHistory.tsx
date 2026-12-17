import ui from "@/shared/ui/layout.module.css";
import panel from "@/shared/ui/panel.module.css";
import type { ProductHistorySummary } from "./types";

const dateTimeFormatter = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});

function formatHistoryDateTime(isoUtc: string): string {
  return dateTimeFormatter.format(new Date(isoUtc));
}

/**
 * Salt okunur, alan bazında ürün işlem geçmişi (T-088 · AC-6.2.1-03/04).
 * Ekleyen, son düzenleyen ve en yeni üstte sıralı eski → yeni değişiklikleri yalnız Program Ekibine gösterir.
 */
export function ProductChangeHistory({ history }: { history: ProductHistorySummary }) {
  return (
    <section className={panel.card} aria-labelledby="product-history-title">
      <div className={ui.stack}>
        <h2 id="product-history-title">İşlem geçmişi</h2>
        <p className={`${ui.small} ${ui.muted}`}>
          Geçmiş kayıtları değiştirilemez ve silinemez; yalnızca Program Ekibi tarafından görülür.
        </p>

        <div className={ui.row}>
          <p className={ui.small}>
            <strong>Ekleyen:</strong>{" "}
            {history.created_by
              ? `${history.created_by.actor_name ?? history.created_by.actor_id ?? "—"} · ${formatHistoryDateTime(history.created_by.at)}`
              : "—"}
          </p>
          <p className={ui.small}>
            <strong>Son düzenleyen:</strong>{" "}
            {history.last_edited_by
              ? `${history.last_edited_by.actor_name ?? history.last_edited_by.actor_id ?? "—"} · ${formatHistoryDateTime(history.last_edited_by.at)}`
              : "—"}
          </p>
        </div>

        {history.entries.length === 0 ? (
          <p className={ui.muted}>Henüz işlem geçmişi kaydı yok.</p>
        ) : (
          <ol className={ui.stack}>
            {history.entries.map((entry) => (
              <li key={entry.id} className={ui.stack}>
                <p>
                  <strong>{entry.action_label}</strong> —{" "}
                  <span>{entry.actor_name ?? entry.actor_id ?? "—"}</span> ·{" "}
                  <span className={ui.muted}>{formatHistoryDateTime(entry.created_at)}</span>
                </p>
                {entry.action === "archived" && entry.reason ? (
                  <p className={ui.small}>
                    <strong>Gerekçe:</strong> {entry.reason}
                  </p>
                ) : null}
                {entry.changes.length > 0 ? (
                  <ul>
                    {entry.changes.map((change) => (
                      <li key={`${entry.id}:${change.field}`} className={ui.small}>
                        <strong>{change.field_label}:</strong> {change.from} → {change.to}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
