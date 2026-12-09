import type { CSSProperties } from "react";
import { formatDate } from "@/shared/format";
import { PRODUCT_STATUS_LABELS } from "@/shared/product-status";
import { FORM_ANCHOR, MAIN_FLOW, stageState, type StageState } from "../status-bar";
import type { StatusBarData } from "../types";
import { RejectionNotice } from "./RejectionNotice";
import { RevisionStatusNotice } from "./RevisionStatusNotice";

// Renk tek başına anlam taşımaz: her aşamada metin ve ikon da vardır (AC-2.4.1-01).
const ACTIVE = "light-dark(#1d4ed8, #93c5fd)";
const WARNING = "light-dark(#b45309, #fbbf24)";
const DANGER = "var(--danger)";

const ICONS: Record<StageState, string> = { done: "✓", active: "●", upcoming: "○" };
const STATE_TEXT: Record<StageState, string> = {
  done: "Tamamlandı",
  active: "Şu an",
  upcoming: "Bekliyor",
};

const frame: CSSProperties = {
  border: "1px solid var(--border)",
  borderRadius: "0.5rem",
  padding: "1rem",
};
const flow: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: "0.5rem",
  listStyle: "none",
  margin: 0,
  padding: 0,
};

function stageStyle(state: StageState, accent: string): CSSProperties {
  const active = state === "active";
  return {
    display: "flex",
    flexDirection: "column",
    padding: "0.5rem 0.75rem",
    border: `${active ? 2 : 1}px solid ${active ? accent : "var(--border)"}`,
    borderRadius: "0.375rem",
    color: active ? accent : state === "upcoming" ? "var(--muted)" : "inherit",
    fontWeight: active ? 700 : 400,
  };
}

const sideBadge = (color: string): CSSProperties => ({
  borderColor: color,
  color,
  fontWeight: 700,
});

const linkButton: CSSProperties = {
  display: "inline-block",
  padding: "0.5rem 1rem",
  border: "1px solid var(--border)",
  borderRadius: "0.375rem",
  background: "var(--foreground)",
  color: "var(--background)",
  textDecoration: "none",
};

function Stage({ stage, data }: { stage: (typeof MAIN_FLOW)[number]; data: StatusBarData }) {
  const state = stageState(data.status, stage);
  const rejected = state === "active" && data.rejection !== null;
  const accent = rejected ? WARNING : ACTIVE;
  return (
    <li aria-current={state === "active" ? "step" : undefined} style={stageStyle(state, accent)}>
      <span>
        <span aria-hidden="true">{rejected ? "⚠" : ICONS[state]}</span>{" "}
        {PRODUCT_STATUS_LABELS[stage]}
        {rejected ? (
          <>
            {" "}
            <span className="badge" style={sideBadge(WARNING)}>
              Geri Çevrildi
            </span>
          </>
        ) : null}
      </span>
      <small className={state === "active" ? undefined : "muted"}>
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
    <section role="alert" aria-labelledby="unpublish-title" className="stack">
      <h2 id="unpublish-title" style={{ color: DANGER }}>
        Ürün yayından kaldırıldı
      </h2>
      <p style={{ whiteSpace: "pre-wrap" }}>
        {unpublish.reason?.trim() || "Gerekçe belirtilmemiş."}
      </p>
      {unpublish.at ? <p className="muted">Kaldırılma tarihi: {formatDate(unpublish.at)}</p> : null}
      <p>
        <a href={`#${FORM_ANCHOR}`} style={linkButton}>
          Düzenleyip Tekrar Gönder
        </a>
      </p>
    </section>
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
      className="stack"
      style={{ ...frame, ...(isUnpublished ? { border: `2px solid ${DANGER}` } : null) }}
    >
      <ol style={flow}>
        {MAIN_FLOW.map((stage) => (
          <Stage key={stage} stage={stage} data={data} />
        ))}
      </ol>

      {isUnpublished || status === "archived" ? (
        <p>
          <span className="badge" style={isUnpublished ? sideBadge(DANGER) : undefined}>
            <span aria-hidden="true">{isUnpublished ? "✕" : "▣"}</span>{" "}
            {PRODUCT_STATUS_LABELS[status]}
          </span>
          {data.last_action_at ? (
            <span className="muted"> · Son işlem: {formatDate(data.last_action_at)}</span>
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
        <section role="status" aria-labelledby="archive-title" className="stack">
          <h2 id="archive-title">Ürün arşivlendi</h2>
          <p>
            Bekleyen güncellemeniz incelemeden çekildi ve Taslak olarak korunuyor. Ürün yayına geri
            alınınca güncellemeyi yeniden gönderebilirsiniz.
          </p>
          {archive_notice.at ? (
            <p className="muted">Arşivlenme tarihi: {formatDate(archive_notice.at)}</p>
          ) : null}
        </section>
      ) : null}
      {unpublish ? <UnpublishAlert unpublish={unpublish} /> : null}
      {revision ? (
        <section aria-labelledby="revision-title" className="stack">
          <h2 id="revision-title">Güncelleme</h2>
          <RevisionStatusNotice
            openRevisionStatus={revision.open_status}
            lastRejection={revision.last_rejection}
          />
        </section>
      ) : null}
    </section>
  );
}
