import { PRODUCT_STATUS_LABELS } from "@/shared/product-status";
import badge from "@/shared/ui/badge.module.css";
import layout from "@/shared/ui/layout.module.css";
import type { OpenRevisionStatus } from "../revision-types";
import type { RejectionInfo } from "../types";
import { RejectionNotice } from "./RejectionNotice";

type Props = {
  /** Ürünün açık revizyonunun durumu; açık revizyon yoksa `null`. */
  openRevisionStatus: OpenRevisionStatus | null;
  /** En son geri çevrilen revizyon; yoksa `null`. */
  lastRejection: RejectionInfo | null;
};

/**
 * Saf bileşen: yayındaki ürünün güncelleme durumu (AC-1.1.5-03, AC-1.1.5-04 gösterim kısmı).
 *  - "Yayında" rozeti her zaman; pending revizyon varsa "Güncelleme incelemede" rozeti.
 *  - Ret bildirimi yalnızca açık (draft/pending) revizyon YOKKEN gösterilir: en son rejected
 *    revizyon yeni revizyon açılana kadar görünür (şema belgesi v1, AC-2.4.1-04).
 * Gerekçe düz metindir (RejectionNotice).
 */
export function RevisionStatusNotice({ openRevisionStatus, lastRejection }: Props) {
  return (
    <div className={layout.stack}>
      <p className={badge.badges}>
        <span className={badge.badge}>{PRODUCT_STATUS_LABELS.published}</span>
        {openRevisionStatus === "pending" ? (
          <>
            {" "}
            <span className={badge.badge}>Güncelleme incelemede</span>
          </>
        ) : null}
      </p>
      {openRevisionStatus === null && lastRejection ? (
        <RejectionNotice
          title="Güncelleme geri çevrildi"
          reason={lastRejection.reason}
          fields={lastRejection.fields}
          decision={lastRejection.decision}
        />
      ) : null}
    </div>
  );
}
