import { formatDate } from "@/shared/format";
import { PRODUCT_STATUS_LABELS } from "@/shared/product-status";
import badge from "@/shared/ui/badge.module.css";
import { buttonClass } from "@/shared/ui/Button";
import { Notice } from "@/shared/ui/Notice";
import { FORM_ANCHOR, MAIN_FLOW, stageState, type StageState } from "../status-bar";
import type { StatusBarData } from "../types";
import notice from "./notice.module.css";
import { RejectionNotice } from "./RejectionNotice";
import { RevisionStatusNotice } from "./RevisionStatusNotice";
import styles from "./StatusBar.module.css";

// Renk tek başına anlam taşımaz: her aşamada metin ve ikon da vardır (AC-2.4.1-01).
const ICONS: Record<StageState, string> = { done: "✓", active: "●", upcoming: "○" };
const STATE_TEXT: Record<StageState, string> = {
  done: "Tamamlandı",
  active: "Şu an",
  upcoming: "Bekliyor",
};

function Stage({ stage, data }: { stage: (typeof MAIN_FLOW)[number]; data: StatusBarData }) {
  const state = stageState(data.status, stage);
  const rejected = state === "active" && data.rejection !== null;
  return (
    <li
      aria-current={state === "active" ? "step" : undefined}
      data-state={state}
      data-rejected={rejected ? "true" : undefined}
      className={styles.stage}
    >
      <span className={styles.stage_label}>
        <span aria-hidden="true">{rejected ? "⚠" : ICONS[state]}</span>{" "}
        {PRODUCT_STATUS_LABELS[stage]}
        {rejected ? (
          <>
            {" "}
            <span className={`${badge.badge} ${styles.badge_danger}`}>Geri Çevrildi</span>
          </>
        ) : null}
      </span>
      <small className={styles.stage_meta}>
        {STATE_TEXT[state]}
        {state === "active" && data.last_action_at
          ? ` · Son işlem: ${formatDate(data.last_action_at)}`
          : null}
      </small>
    </li>
  );
}

/** Yayından kaldırma uyarısı (AC-2.4.2-01/02): gerekçe düz metin, tarih ve forma çapa. */
function UnpublishAlert({ unpublish }: { unpublish: NonNullable<StatusBarData["unpublish"]> }) {
  return (
    <Notice
      tone="error"
      role="alert"
      aria-labelledby="unpublish-title"
      title={
        <h2 id="unpublish-title" className={notice.heading}>
          Ürün yayından kaldırıldı
        </h2>
      }
    >
      <p className={notice.pre}>{unpublish.reason?.trim() || "Gerekçe belirtilmemiş."}</p>
      {unpublish.at ? <p>Kaldırılma tarihi: {formatDate(unpublish.at)}</p> : null}
      <p>
        <a href={`#${FORM_ANCHOR}`} className={buttonClass({ variant: "secondary" })}>
          Düzenleyip Tekrar Gönder
        </a>
      </p>
    </Notice>
  );
}

/**
 * Saf bileşen: ürünün süreç durum çubuğu (US-2.4.1, US-2.4.2). Veri çekmez.
 *  - Ana akış Taslak → İnceleme Bekliyor → Yayında; aktif aşama vurgulu, son işlem tarihiyle.
 *  - Yayından Kaldırıldı ve Arşivlendi yan durum rozetidir; kaldırılınca çubuk kırmızı uyarıya döner.
 *  - Geri çevrilmiş taslak "Geri Çevrildi" etiketiyle uyarı renginde, gerekçe hemen altında.
 *  - Yayındaki ürün "Yayında" kalır; bekleyen ya da reddedilmiş güncelleme ayrı bölümde.
 * Gerekçeler düz metindir, HTML çalışmaz.
 */
export function StatusBar({ data }: { data: StatusBarData }) {
  const { status, unpublish, rejection, revision, archive_notice } = data;
  const isUnpublished = status === "unpublished";
  return (
    <section
      aria-label="Ürün durumu"
      className={styles.status_bar}
      data-unpublished={isUnpublished ? "true" : undefined}
    >
      <ol className={styles.flow}>
        {MAIN_FLOW.map((stage) => (
          <Stage key={stage} stage={stage} data={data} />
        ))}
      </ol>

      {isUnpublished || status === "archived" ? (
        <p className={styles.side}>
          <span className={isUnpublished ? `${badge.badge} ${styles.badge_danger}` : badge.badge}>
            <span aria-hidden="true">{isUnpublished ? "✕" : "▣"}</span>{" "}
            {PRODUCT_STATUS_LABELS[status]}
          </span>
          {data.last_action_at ? (
            <span className={styles.side_meta}>
              {" "}
              · Son işlem: {formatDate(data.last_action_at)}
            </span>
          ) : null}
        </p>
      ) : null}

      {rejection ? (
        <RejectionNotice
          reason={rejection.reason}
          fields={rejection.fields}
          decision={rejection.decision}
        />
      ) : null}
      {archive_notice ? (
        <Notice
          tone="info"
          role="status"
          aria-labelledby="archive-title"
          title={
            <h2 id="archive-title" className={notice.heading}>
              Ürün arşivlendi
            </h2>
          }
        >
          <p>
            Bekleyen güncellemeniz incelemeden çekildi ve Taslak olarak korunuyor. Ürün yayına geri
            alınınca güncellemeyi yeniden gönderebilirsiniz.
          </p>
          {archive_notice.at ? <p>Arşivlenme tarihi: {formatDate(archive_notice.at)}</p> : null}
        </Notice>
      ) : null}
      {unpublish ? <UnpublishAlert unpublish={unpublish} /> : null}
      {revision ? (
        <section aria-labelledby="revision-title" className={styles.section}>
          <h2 id="revision-title" className={styles.section_title}>
            Güncelleme
          </h2>
          <RevisionStatusNotice
            openRevisionStatus={revision.open_status}
            lastRejection={revision.last_rejection}
          />
        </section>
      ) : null}
    </section>
  );
}
