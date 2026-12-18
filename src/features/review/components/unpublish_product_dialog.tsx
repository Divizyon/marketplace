"use client";

import { startTransition, useActionState, useId, useRef, useState } from "react";
import type { ProductStatus } from "@/shared/product-status";
import { INITIAL_FORM_STATE } from "@/shared/result";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import { WarningIcon } from "@/shared/ui/icons";
import { Notice } from "@/shared/ui/Notice";
import styles from "@/shared/ui/dialog.module.css";
import { own_team_button_props } from "./own_team_notice";
import { MIN_UNPUBLISH_REASON_LENGTH, read_unpublish_reason } from "../schemas";
import type { UnpublishProductAction } from "../types";

const MODES = {
  unpublish: {
    button: "Yayından Kaldır",
    title: "Ürünü yayından kaldır",
    effect: "vitrinden kaldırılacak ve açık güncellemeleri iptal edilecek.",
    pending: "Yayından kaldırılıyor…",
  },
  archive: {
    button: "Arşivle",
    title: "Ürünü arşivle",
    effect: "vitrin listesinden kaldırılacak; doğrudan bağlantıyla “Arşiv” rozetiyle açılacak.",
    pending: "Arşivleniyor…",
  },
} as const;

export function UnpublishProductDialog({
  mode = "unpublish",
  product_name,
  status,
  has_pending_revision = false,
  action,
  disabled_reason_id = null,
}: {
  mode?: keyof typeof MODES;
  product_name: string;
  status: ProductStatus;
  has_pending_revision?: boolean;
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

  const copy = MODES[mode];
  const { text, length } = read_unpublish_reason(reason);
  const reason_error = state.fieldErrors?.reason;
  const confirm_disabled = pending || length < MIN_UNPUBLISH_REASON_LENGTH;

  if (disabled_reason_id) {
    return (
      <Button variant="secondary" {...own_team_button_props(disabled_reason_id)}>
        {copy.button}
      </Button>
    );
  }

  return (
    <>
      <Button variant="secondary" onClick={() => dialog.current?.showModal()}>
        {copy.button}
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
          <h2 id={title_id}>{copy.title}</h2>
          <p>
            “{product_name}” {copy.effect}
          </p>
          {mode === "archive" && has_pending_revision ? (
            <Notice
              tone="info"
              title="Bu ürünün bekleyen güncellemesi incelemeden çekilip Taslak olarak korunacak."
            />
          ) : null}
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
              {pending ? copy.pending : copy.button}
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
