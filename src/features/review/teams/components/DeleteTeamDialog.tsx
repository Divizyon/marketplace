"use client";

import { startTransition, useActionState, useId, useRef } from "react";
import { INITIAL_FORM_STATE } from "@/shared/result";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import styles from "@/shared/ui/dialog.module.css";
import form from "@/shared/ui/form.module.css";
import ui from "@/shared/ui/layout.module.css";
import type { DeleteTeamAction } from "../types";

/**
 * Ekibi siler (T-089 · AC-6.2.2-03). Ürünü olan ekip silinemez: düğme yerine nedeni gösterilir
 * (DESIGN.md · Buton: devre dışı yerine ipucu). Kural veritabanında da RESTRICT ile korunur.
 */
export function DeleteTeamDialog({
  team_name,
  has_any_products,
  action,
}: {
  team_name: string;
  has_any_products: boolean;
  action: DeleteTeamAction;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title_id = useId();
  const [state, submit, pending] = useActionState(action, INITIAL_FORM_STATE);

  if (has_any_products) {
    return <span className={`${ui.small} ${ui.muted}`}>Ürünü olduğu için silinemez</span>;
  }

  return (
    <>
      <Button variant="secondary" compact onClick={() => dialog.current?.showModal()}>
        Sil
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
          <h2 id={title_id}>Ekibi sil</h2>
          <p>“{team_name}” kalıcı olarak silinecek. Bu ekibe bağlı ürün bulunmuyor.</p>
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
