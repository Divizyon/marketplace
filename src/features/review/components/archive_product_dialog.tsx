"use client";

import { startTransition, useActionState, useId, useRef } from "react";
import type { ProductStatus } from "@/shared/product-status";
import { INITIAL_FORM_STATE } from "@/shared/result";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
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
      <button type="button" {...own_team_button_props(disabled_reason_id)}>
        {text.button}
      </button>
    );
  }

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()}>
        {text.button}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={title_id}
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <div className="stack">
          <h2 id={title_id}>{text.title}</h2>
          <p>
            “{product_name}” {text.effect}
          </p>
          {mode === "archive" && has_pending_revision ? (
            <p className="alert">
              Bu ürünün bekleyen güncellemesi incelemeden çekilip Taslak olarak korunacak.
            </p>
          ) : null}
          {state.error ? <ErrorMessage message={state.error} /> : null}
          <button type="button" disabled={pending} onClick={() => dialog.current?.close()}>
            Vazgeç
          </button>
          <button type="button" disabled={pending} onClick={() => startTransition(() => submit())}>
            {pending ? text.pending : text.button}
          </button>
        </div>
      </dialog>
    </>
  );
}
