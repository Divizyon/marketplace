"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useId, useRef, useState } from "react";
import { REVISION_FIELDS, type RevisionField } from "@/shared/revision/revision-fields";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import { WarningIcon } from "@/shared/ui/icons";
import ui from "@/shared/ui/layout.module.css";
import dialog_styles from "../../components/dialog.module.css";
import { OwnTeamNotice, own_team_button_props } from "../../components/own_team_notice";
import { MIN_REJECTION_REASON_LENGTH, read_rejection_reason } from "../../decision/schemas";
import { call_decision } from "../../decision/network_guard";
import { DECISION_FIELDS, DECISION_MESSAGES, type DecisionState } from "../../decision/types";
import { revisionFieldLabel } from "../field-labels";
import type { ApprovalAction, PreviewKind, RejectionAction } from "../types";

const INITIAL: DecisionState = {};

/** Karar sonrası dönülecek sayfa: inceleme kuyruğu. */
export const REVIEW_QUEUE_PATH = "/review";

/** Onay penceresi metinleri (AC-2.3.1-01): ürün adı ve yapılacak işlem. */
export const APPROVAL_DIALOG_TEXT = {
  submission: {
    title: "Ürünü yayımla",
    effect: (name: string) => `“${name}” onaylanıp vitrinde yayımlanacak.`,
  },
  revision: {
    title: "Güncellemeyi onayla",
    effect: (name: string) =>
      `“${name}” ürününün güncellemesi onaylanacak; vitrindeki sürüm bu güncellemeyle değişecek.`,
  },
} as const;

export type DecisionTarget = {
  kind: PreviewKind;
  /** Onay penceresinde gösterilen ürün adı. */
  product_name: string;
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
 * "Onayla ve yayımla" önce onay penceresini açar (AC-2.3.1-01 · TS-F2.3-001); action yalnızca
 * penceredeki onayla çağrılır. Vazgeç ve Esc hiçbir şeyi çağırmaz; istek sürerken pencere
 * kapatılamaz. Action yanıt verince pencere kapanır ve mesajlar paneldeki yerlerinde görünür
 * (partner hatası onay kutusunun altında). Kalıp: components/archive_product_dialog.
 *
 * Sonuçlar (mesajlar decision/types `DECISION_MESSAGES`, ham hata gösterilmez):
 *  - başarı → action sunucuda revalidate eder; istemci kuyruğa döner (`router.push`). Next 16'da
 *    `redirect` olay işleyicisinde kullanılamaz, action ise başarısızlıkta durum döndürdüğü için
 *    yönlendirme istemcide yapılır (docs: functions/redirect, functions/use-router).
 *  - `stale` (DB null) → mesaj + `router.refresh()`: sayfa güncel durumla yeniden çizilir.
 *  - Ağ kesikken ya da istek düşerken (AC-2.3.1-03 · TS-F2.3-006) action fırlatmaz: çevrimdışıysa
 *    istek gönderilmez, ağ ve beklenmeyen hata paneldeki mesaj yerinde görünür (decision/network_guard).
 *  - `fieldErrors.partner_approved` (22023) onay kutusunda; gerekçe/alan hataları ret formunda.
 *
 * `own_team` (PO 10 Ara · T-002): ürün kendi ekibinin; iki düğme `disabled` yerine `aria-disabled`
 * taşır (odaklanabilir), `title` ve `aria-describedby` ile görünür açıklamaya bağlanır; tıklama
 * pencere açmaz, action çağırmaz.
 */
export function DecisionPanel({
  target,
  own_team = false,
}: {
  target: DecisionTarget | null;
  own_team?: boolean;
}) {
  const own_team_id = useId();
  const router = useRouter();
  const partner_id = useId();
  const partner_error_id = useId();
  const reason_id = useId();
  const counter_id = useId();
  const reason_error_id = useId();
  const fields_error_id = useId();
  const dialog_title_id = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  const [partner_approved, set_partner_approved] = useState(false);
  const [rejecting, set_rejecting] = useState(false);
  const [reason, set_reason] = useState("");
  const [fields, set_fields] = useState<RevisionField[]>([]);
  const [last, set_last] = useState<"approve" | "reject" | null>(null);

  const [approve_state, approve, approving] = useActionState<DecisionState, boolean>(
    (state, value) =>
      target
        ? call_decision(() => target.approve(state, value), DECISION_MESSAGES.approveNetwork)
        : Promise.resolve(state),
    INITIAL,
  );
  const [reject_state, reject, rejecting_pending] = useActionState<
    DecisionState,
    { reason: string; rejected_fields: RevisionField[] | null }
  >(
    (state, payload) =>
      target
        ? call_decision(() => target.reject(state, payload), DECISION_MESSAGES.rejectNetwork)
        : Promise.resolve(state),
    INITIAL,
  );

  const succeeded = Boolean(approve_state.success || reject_state.success);
  const stale = Boolean(approve_state.stale || reject_state.stale);

  useEffect(() => {
    if (succeeded) router.push(REVIEW_QUEUE_PATH);
  }, [succeeded, router]);

  useEffect(() => {
    if (stale) router.refresh();
  }, [stale, router]);

  // Action yanıt verince pencere kapanır; sonuç mesajları panelde gösterilir.
  useEffect(() => {
    if (!approving && dialog.current?.open) dialog.current.close();
  }, [approve_state, approving]);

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
    <div className={ui.stack}>
      <div role="group" aria-label="İnceleme kararı" className={ui.row}>
        {own_team ? (
          <>
            <Button variant="primary" {...own_team_button_props(own_team_id)}>
              Onayla ve yayımla
            </Button>
            <Button variant="secondary" {...own_team_button_props(own_team_id)}>
              Geri çevir
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="primary"
              disabled={locked || rejecting || (needs_partner && !partner_approved)}
              onClick={() => dialog.current?.showModal()}
            >
              Onayla ve yayımla
            </Button>
            <Button
              variant="secondary"
              disabled={locked || rejecting}
              onClick={() => set_rejecting(true)}
              aria-expanded={rejecting}
            >
              Geri çevir
            </Button>
          </>
        )}
      </div>
      {own_team ? <OwnTeamNotice id={own_team_id} /> : null}

      {target && needs_partner && !rejecting ? (
        <div className={ui.stack_tight}>
          <label htmlFor={partner_id} className={form.check}>
            <input
              id={partner_id}
              type="checkbox"
              checked={partner_approved}
              disabled={locked}
              onChange={(event) => set_partner_approved(event.target.checked)}
              aria-invalid={Boolean(partner_error)}
              aria-describedby={partner_error ? partner_error_id : undefined}
            />
            Partner bu ürünün yayımlanmasını onayladı
          </label>
          {partner_error ? (
            <small className={form.error} id={partner_error_id} role="alert">
              <WarningIcon size={16} />
              {partner_error}
            </small>
          ) : null}
        </div>
      ) : null}

      {target && rejecting ? (
        <section aria-label="Geri çevirme" className={form.form}>
          <div className={form.field}>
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
            <small className={form.help} id={counter_id}>
              {length} karakter · En az {MIN_REJECTION_REASON_LENGTH} karakter
            </small>
            {reason_error ? (
              <small className={form.error} id={reason_error_id} role="alert">
                <WarningIcon size={16} />
                {reason_error}
              </small>
            ) : null}
          </div>
          <fieldset
            className={form.field}
            disabled={locked}
            aria-describedby={fields_error ? fields_error_id : undefined}
          >
            <legend>Düzeltilmesi gereken alanlar (isteğe bağlı)</legend>
            <div className={form.options}>
              {REVISION_FIELDS.map((field) => (
                <label key={field} className={form.check}>
                  <input
                    type="checkbox"
                    checked={fields.includes(field)}
                    onChange={(event) => toggle_field(field, event.target.checked)}
                  />
                  {revisionFieldLabel(field)}
                </label>
              ))}
            </div>
            {fields_error ? (
              <small className={form.error} id={fields_error_id} role="alert">
                <WarningIcon size={16} />
                {fields_error}
              </small>
            ) : null}
          </fieldset>
          <div className={form.actions}>
            <Button
              variant="secondary"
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
            </Button>
            <Button variant="text" disabled={pending} onClick={() => set_rejecting(false)}>
              Vazgeç
            </Button>
          </div>
        </section>
      ) : null}

      {error ? <ErrorMessage message={error} /> : null}

      {target ? (
        // display veren sınıf <dialog>'a verilmez: kapalıyken tarayıcının gizlemesini bozar.
        <dialog
          ref={dialog}
          className={dialog_styles.dialog}
          aria-labelledby={dialog_title_id}
          onCancel={(event) => {
            if (approving) event.preventDefault();
          }}
        >
          <div className={dialog_styles.body}>
            <h2 id={dialog_title_id}>{APPROVAL_DIALOG_TEXT[target.kind].title}</h2>
            <p>{APPROVAL_DIALOG_TEXT[target.kind].effect(target.product_name)}</p>
            <div className={form.actions}>
              <Button
                variant="primary"
                disabled={locked}
                onClick={() => {
                  set_last("approve");
                  startTransition(() => approve(needs_partner ? partner_approved : false));
                }}
              >
                {approving ? "Yayımlanıyor…" : "Onayla ve yayımla"}
              </Button>
              <Button variant="text" disabled={approving} onClick={() => dialog.current?.close()}>
                Vazgeç
              </Button>
            </div>
          </div>
        </dialog>
      ) : null}
    </div>
  );
}
