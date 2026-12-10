"use client";

import { startTransition, useActionState, useId, useRef, useState } from "react";
import type { ProductStatus } from "@/shared/product-status";
import { INITIAL_FORM_STATE } from "@/shared/result";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { own_team_button_props } from "./own_team_notice";
import { MIN_UNPUBLISH_REASON_LENGTH, read_unpublish_reason } from "../schemas";
import type { UnpublishProductAction } from "../types";

export function UnpublishProductDialog({
  product_name,
  status,
  action,
  disabled_reason_id = null,
}: {
  product_name: string;
  status: ProductStatus;
  /**
   * Kendi ekibinin ürünü (PO 10 Ara): kartta görünen açıklamanın id'si. Verilirse düğme
   * `aria-disabled` + `title` + `aria-describedby` ile pasif olur, pencere açılmaz.
   */
  disabled_reason_id?: string | null;
  action: UnpublishProductAction;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title_id = useId();
  const reason_id = useId();
  const counter_id = useId();
  const error_id = useId();
  const [reason, set_reason] = useState("");
  const [state, submit, pending] = useActionState(action, INITIAL_FORM_STATE);

  if (status !== "published" || state.success) return null;

  const { text, length } = read_unpublish_reason(reason);
  const reason_error = state.fieldErrors?.reason;
  const confirm_disabled = pending || length < MIN_UNPUBLISH_REASON_LENGTH;

  if (disabled_reason_id) {
    return (
      <button type="button" {...own_team_button_props(disabled_reason_id)}>
        Yayından Kaldır
      </button>
    );
  }

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()}>
        Yayından Kaldır
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={title_id}
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <div className="stack">
          <h2 id={title_id}>Ürünü yayından kaldır</h2>
          <p>“{product_name}” vitrinden kaldırılacak ve açık güncellemeleri iptal edilecek.</p>
          <div className="field">
            <label htmlFor={reason_id}>Gerekçe</label>
            <textarea
              id={reason_id}
              value={reason}
              rows={4}
              disabled={pending}
              onChange={(event) => set_reason(event.target.value)}
              aria-invalid={Boolean(reason_error)}
              aria-describedby={reason_error ? counter_id + " " + error_id : counter_id}
            />
            <small className="muted" id={counter_id}>
              {length} karakter · En az {MIN_UNPUBLISH_REASON_LENGTH} karakter
            </small>
            {reason_error ? (
              <small className="field-error" id={error_id} role="alert">
                {reason_error}
              </small>
            ) : null}
          </div>
          {state.error ? <ErrorMessage message={state.error} /> : null}
          <button type="button" disabled={pending} onClick={() => dialog.current?.close()}>
            Vazgeç
          </button>
          <button
            type="button"
            disabled={confirm_disabled}
            onClick={() => startTransition(() => submit(text))}
          >
            {pending ? "Yayından kaldırılıyor…" : "Yayından Kaldır"}
          </button>
        </div>
      </dialog>
    </>
  );
}
