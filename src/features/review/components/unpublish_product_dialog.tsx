"use client";

import { startTransition, useActionState, useId, useRef, useState } from "react";
import type { ProductStatus } from "@/shared/product-status";
import { INITIAL_FORM_STATE } from "@/shared/result";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import { WarningIcon } from "@/shared/ui/icons";
import styles from "@/shared/ui/dialog.module.css";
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
      <Button variant="secondary" {...own_team_button_props(disabled_reason_id)}>
        Yayından Kaldır
      </Button>
    );
  }

  return (
    <>
      <Button variant="secondary" onClick={() => dialog.current?.showModal()}>
        Yayından Kaldır
      </Button>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby={title_id}
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <div className={styles.body}>
          <h2 id={title_id}>Ürünü yayından kaldır</h2>
          <p>“{product_name}” vitrinden kaldırılacak ve açık güncellemeleri iptal edilecek.</p>
          <div className={form.field}>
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
            <small className={form.help} id={counter_id}>
              {length} karakter · En az {MIN_UNPUBLISH_REASON_LENGTH} karakter
            </small>
            {reason_error ? (
              <small className={form.error} id={error_id} role="alert">
                <WarningIcon size={16} />
                {reason_error}
              </small>
            ) : null}
          </div>
          {state.error ? <ErrorMessage message={state.error} /> : null}
          <div className={form.actions}>
            <Button
              variant="primary"
              disabled={confirm_disabled}
              onClick={() => startTransition(() => submit(text))}
            >
              {pending ? "Yayından kaldırılıyor…" : "Yayından Kaldır"}
            </Button>
            <Button variant="text" disabled={pending} onClick={() => dialog.current?.close()}>
              Vazgeç
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
