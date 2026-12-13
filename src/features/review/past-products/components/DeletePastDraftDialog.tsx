"use client";

import { startTransition, useActionState, useId, useRef } from "react";
import { INITIAL_FORM_STATE } from "@/shared/result";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import styles from "@/shared/ui/dialog.module.css";
import form from "@/shared/ui/form.module.css";
import type { PastDraftAction } from "../types";

/** Yayımlanmamış geçmiş dönem taslağını onay ile yumuşak siler (T-086 · AC-6.1.1-06). */
export function DeletePastDraftDialog({
  product_name,
  action,
}: {
  product_name: string;
  action: PastDraftAction;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title_id = useId();
  const [state, submit, pending] = useActionState(action, INITIAL_FORM_STATE);

  return (
    <>
      <Button variant="secondary" compact onClick={() => dialog.current?.showModal()}>
        Taslağı sil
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
          <h2 id={title_id}>Taslağı sil</h2>
          <p>“{product_name}” taslağı silinecek. Yayımlanmamış taslaklar listeden kaldırılır.</p>
          {state.error ? <ErrorMessage message={state.error} /> : null}
          <div className={form.actions}>
            <Button
              variant="primary"
              disabled={pending}
              onClick={() => startTransition(() => submit())}
            >
              {pending ? "Siliniyor…" : "Sil"}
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
