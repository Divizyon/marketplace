"use client";

import { startTransition, useActionState, useId, useRef } from "react";
import type { ProductStatus } from "@/shared/product-status";
import { INITIAL_FORM_STATE } from "@/shared/result";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import { Notice } from "@/shared/ui/Notice";
import styles from "@/shared/ui/dialog.module.css";
import { own_team_button_props } from "./own_team_notice";
import type { ArchiveProductAction } from "../types";

const MODES = {
  archive: {
    status: "published",
    button: "Arşivle",
    title: "Ürünü arşivle",
    effect: "vitrin listesinden kaldırılacak; doğrudan bağlantıyla “Arşiv” rozetiyle açılacak.",
    pending: "Arşivleniyor…",
  },
  unarchive: {
    status: "archived",
    button: "Yayına Al",
    title: "Ürünü yayına al",
    effect: "son onaylı sürümüyle tekrar yayına alınacak.",
    pending: "Yayına alınıyor…",
  },
} as const;

export function ArchiveProductDialog({
  mode,
  product_name,
  status,
  has_pending_revision = false,
  action,
  disabled_reason_id = null,
}: {
  mode: keyof typeof MODES;
  product_name: string;
  status: ProductStatus;
  has_pending_revision?: boolean;
  /**
   * Kendi ekibinin ürünü (PO 10 Ara): kartta görünen açıklamanın id'si. Verilirse düğme
   * `aria-disabled` + `title` + `aria-describedby` ile pasif olur, pencere açılmaz.
   */
  disabled_reason_id?: string | null;
  action: ArchiveProductAction;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title_id = useId();
  const [state, submit, pending] = useActionState(action, INITIAL_FORM_STATE);
  const text = MODES[mode];

  if (status !== text.status || state.success) return null;

  if (disabled_reason_id) {
    return (
      <Button variant="secondary" {...own_team_button_props(disabled_reason_id)}>
        {text.button}
      </Button>
    );
  }

  return (
    <>
      <Button variant="secondary" onClick={() => dialog.current?.showModal()}>
        {text.button}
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
          <h2 id={title_id}>{text.title}</h2>
          <p>
            “{product_name}” {text.effect}
          </p>
          {mode === "archive" && has_pending_revision ? (
            <Notice
              tone="info"
              title="Bu ürünün bekleyen güncellemesi incelemeden çekilip Taslak olarak korunacak."
            />
          ) : null}
          {state.error ? <ErrorMessage message={state.error} /> : null}
          <div className={form.actions}>
            <Button
              variant="primary"
              disabled={pending}
              onClick={() => startTransition(() => submit())}
            >
              {pending ? text.pending : text.button}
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
