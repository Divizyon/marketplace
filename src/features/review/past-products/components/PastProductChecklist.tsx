import badge from "@/shared/ui/badge.module.css";
import ui from "@/shared/ui/layout.module.css";
import panel from "@/shared/ui/panel.module.css";
import type { PastProductChecklistResult } from "../types";

/**
 * Geçmiş dönem ürünü yayımlama kontrol listesi (T-086 · AC-6.1.1-02).
 * Eksik zorunlu alanları (açıklamada 300 karakter alt sınırı yok) kullanıcıya tek listede gösterir.
 */
export function PastProductChecklist({ checklist }: { checklist: PastProductChecklistResult }) {
  return (
    <section className={panel.card} aria-labelledby="past-publish-checklist-title">
      <div className={ui.stack}>
        <div className={ui.row}>
          <h3 id="past-publish-checklist-title">Yayımlama kontrol listesi</h3>
          <span className={checklist.ready ? `${badge.badge} ${badge.accent}` : badge.badge}>
            {checklist.ready ? "Yayımlamaya hazır" : `${checklist.missing.length} eksik`}
          </span>
        </div>
        <ul className={ui.stack}>
          {checklist.items.map((item) => (
            <li key={item.field} className={ui.row}>
              <span className={item.satisfied ? `${badge.badge} ${badge.accent}` : badge.badge}>
                {item.satisfied ? "Tamam" : "Eksik"}
              </span>
              <span>
                <strong>{item.label}</strong>
                {!item.satisfied && item.reason ? ` — ${item.reason}` : null}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
