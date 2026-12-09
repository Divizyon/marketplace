"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useId, useState } from "react";
import { REVISION_FIELDS, type RevisionField } from "@/shared/revision/revision-fields";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { MIN_REJECTION_REASON_LENGTH, read_rejection_reason } from "../../decision/schemas";
import { DECISION_FIELDS, type DecisionState } from "../../decision/types";
import { revisionFieldLabel } from "../field-labels";
import type { ApprovalAction, PreviewKind, RejectionAction } from "../types";

const INITIAL: DecisionState = {};

/** Karar sonrası dönülecek sayfa: inceleme kuyruğu. */
export const REVIEW_QUEUE_PATH = "/review";

export type DecisionTarget = {
  kind: PreviewKind;
  has_partner: boolean;
  /** Kimlik ve sürüm bağlanmış action'lar (ReviewActions, sunucuda). */
  approve: ApprovalAction;
  reject: RejectionAction;
};

/**
 * Onay ve ret (T-020, T-021 · AC-2.2.1-01). `target` yoksa başvuru incelemede değildir: düğmeler
 * pasif kalır. Bileşen her durumda aynı yerde çizilir; böylece "artık incelemeye açık değil"
 * yanıtından sonra sayfa yenilendiğinde (düğmeler pasifleşir) mesaj kaybolmaz.
 *
 * Sonuçlar (mesajlar decision/types `DECISION_MESSAGES`, ham hata gösterilmez):
 *  - başarı → action sunucuda revalidate eder; istemci kuyruğa döner (`router.push`). Next 16'da
 *    `redirect` olay işleyicisinde kullanılamaz, action ise başarısızlıkta durum döndürdüğü için
 *    yönlendirme istemcide yapılır (docs: functions/redirect, functions/use-router).
 *  - `stale` (DB null) → mesaj + `router.refresh()`: sayfa güncel durumla yeniden çizilir.
 *  - `fieldErrors.partner_approved` (22023) onay kutusunda; gerekçe/alan hataları ret formunda.
 */
export function DecisionPanel({ target }: { target: DecisionTarget | null }) {
  const router = useRouter();
  const partner_id = useId();
  const partner_error_id = useId();
  const reason_id = useId();
  const counter_id = useId();
  const reason_error_id = useId();
  const fields_error_id = useId();

  const [partner_approved, set_partner_approved] = useState(false);
  const [rejecting, set_rejecting] = useState(false);
  const [reason, set_reason] = useState("");
  const [fields, set_fields] = useState<RevisionField[]>([]);
  const [last, set_last] = useState<"approve" | "reject" | null>(null);

  const [approve_state, approve, approving] = useActionState<DecisionState, boolean>(
    (state, value) => (target ? target.approve(state, value) : Promise.resolve(state)),
    INITIAL,
  );
  const [reject_state, reject, rejecting_pending] = useActionState<
    DecisionState,
    { reason: string; rejected_fields: RevisionField[] | null }
  >((state, payload) => (target ? target.reject(state, payload) : Promise.resolve(state)), INITIAL);

  const succeeded = Boolean(approve_state.success || reject_state.success);
  const stale = Boolean(approve_state.stale || reject_state.stale);

  useEffect(() => {
    if (succeeded) router.push(REVIEW_QUEUE_PATH);
  }, [succeeded, router]);

  useEffect(() => {
    if (stale) router.refresh();
  }, [stale, router]);

  const pending = approving || rejecting_pending;
  const locked = !target || pending || succeeded || stale;
  const needs_partner = Boolean(target?.has_partner);
  const { text, length } = read_rejection_reason(reason);

  const partner_error = approve_state.fieldErrors?.[DECISION_FIELDS.partnerApproved];
  const reason_error = reject_state.fieldErrors?.[DECISION_FIELDS.reason];
  const fields_error = reject_state.fieldErrors?.[DECISION_FIELDS.rejectedFields];
  // Son işlemin genel hatası; iki form da aynı yerde gösterir.
  const error =
    last === "approve" ? approve_state.error : last === "reject" ? reject_state.error : undefined;

  const toggle_field = (field: RevisionField, checked: boolean) =>
    set_fields((current) =>
      checked ? [...current, field] : current.filter((value) => value !== field),
    );

  return (
    <div className="stack">
      <div role="group" aria-label="İnceleme kararı" style={{ display: "flex", gap: "0.5rem" }}>
        <button
          type="button"
          disabled={locked || rejecting || (needs_partner && !partner_approved)}
          onClick={() => {
            set_last("approve");
            startTransition(() => approve(needs_partner ? partner_approved : false));
          }}
        >
          {approving ? "Yayımlanıyor…" : "Onayla ve yayımla"}
        </button>
        <button
          type="button"
          disabled={locked || rejecting}
          onClick={() => set_rejecting(true)}
          aria-expanded={rejecting}
        >
          Geri çevir
        </button>
      </div>

      {target && needs_partner && !rejecting ? (
        <div className="field">
          <label htmlFor={partner_id}>
            <input
              id={partner_id}
              type="checkbox"
              checked={partner_approved}
              disabled={locked}
              onChange={(event) => set_partner_approved(event.target.checked)}
              aria-invalid={Boolean(partner_error)}
              aria-describedby={partner_error ? partner_error_id : undefined}
            />{" "}
            Partner bu ürünün yayımlanmasını onayladı
          </label>
          {partner_error ? (
            <small className="field-error" id={partner_error_id} role="alert">
              {partner_error}
            </small>
          ) : null}
        </div>
      ) : null}

      {target && rejecting ? (
        <section aria-label="Geri çevirme" className="stack">
          <div className="field">
            <label htmlFor={reason_id}>Gerekçe</label>
            <textarea
              id={reason_id}
              value={reason}
              rows={4}
              disabled={locked}
              onChange={(event) => set_reason(event.target.value)}
              aria-invalid={Boolean(reason_error)}
              aria-describedby={reason_error ? `${counter_id} ${reason_error_id}` : counter_id}
            />
            <small className="muted" id={counter_id}>
              {length} karakter · En az {MIN_REJECTION_REASON_LENGTH} karakter
            </small>
            {reason_error ? (
              <small className="field-error" id={reason_error_id} role="alert">
                {reason_error}
              </small>
            ) : null}
          </div>
          <fieldset disabled={locked} aria-describedby={fields_error ? fields_error_id : undefined}>
            <legend>Düzeltilmesi gereken alanlar (isteğe bağlı)</legend>
            {REVISION_FIELDS.map((field) => (
              <label key={field} style={{ display: "block" }}>
                <input
                  type="checkbox"
                  checked={fields.includes(field)}
                  onChange={(event) => toggle_field(field, event.target.checked)}
                />{" "}
                {revisionFieldLabel(field)}
              </label>
            ))}
            {fields_error ? (
              <small className="field-error" id={fields_error_id} role="alert">
                {fields_error}
              </small>
            ) : null}
          </fieldset>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button type="button" disabled={pending} onClick={() => set_rejecting(false)}>
              Vazgeç
            </button>
            <button
              type="button"
              disabled={locked || length < MIN_REJECTION_REASON_LENGTH}
              onClick={() => {
                set_last("reject");
                startTransition(() =>
                  reject({
                    reason: text,
                    rejected_fields: fields.length > 0 ? fields : null,
                  }),
                );
              }}
            >
              {rejecting_pending ? "Geri çevriliyor…" : "Geri çevirmeyi gönder"}
            </button>
          </div>
        </section>
      ) : null}

      {error ? <ErrorMessage message={error} /> : null}
    </div>
  );
}
