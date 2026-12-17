"use client";

import { startTransition, useActionState, useEffect, useId, useRef, type FormEvent } from "react";
import { INITIAL_FORM_STATE, type FormState } from "@/shared/result";
import { Button } from "@/shared/ui/Button";
import styles from "@/shared/ui/dialog.module.css";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import { FIELD_LABELS, REASON_MAX } from "../rules";
import type { TeamIdentityField } from "../types";

type RemoveAction = (state: FormState, form_data: FormData) => Promise<FormState>;

/** Program Ekibi'nin uygunsuz içeriği kaldırması (AC-7.3.2-04). Yalnız dolu alanlar seçilir. */
export function RemoveContentDialog({
  team_name,
  fields,
  action,
}: {
  team_name: string;
  fields: readonly TeamIdentityField[];
  action: RemoveAction;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title_id = useId();
  const [state, submit, pending] = useActionState(action, INITIAL_FORM_STATE);

  useEffect(() => {
    if (state.success) dialog.current?.close();
  }, [state]);

  // Alanlar sıfırlanmasın diye `action` yerine `onSubmit`: hatada seçim ve gerekçe ekranda kalır.
  function remove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form_data = new FormData(event.currentTarget);
    startTransition(() => submit(form_data));
  }

  if (fields.length === 0) return null;
  return (
    <div>
      <Button variant="secondary" onClick={() => dialog.current?.showModal()}>
        İçerik kaldır
      </Button>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby={title_id}
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <form className={styles.body} onSubmit={remove}>
          <h2 id={title_id}>Ekip içeriğini kaldır</h2>
          <p>
            Seçtiğiniz içerik “{team_name}” ekibinin sayfasından hemen kalkar ve işlem geçmişine
            yazılır. Ekip yeni içerik ekleyebilir.
          </p>
          <fieldset className={form.field}>
            <legend>Kaldırılacak içerik</legend>
            <div className={form.options}>
              {fields.map((field) => (
                <label key={field} className={form.check}>
                  <input type="checkbox" name="fields" value={field} />
                  {FIELD_LABELS[field]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className={form.field}>
            <label htmlFor="team-removal-reason">Gerekçe (isteğe bağlı)</label>
            <textarea id="team-removal-reason" name="reason" rows={3} maxLength={REASON_MAX} />
            <p className={form.help}>Ekip üyeleri işlem geçmişinde görür.</p>
          </div>
          {state.error ? <ErrorMessage message={state.error} /> : null}
          <div className={form.actions}>
            <Button type="submit" disabled={pending}>
              {pending ? "Kaldırılıyor…" : "Kaldır"}
            </Button>
            <Button variant="text" disabled={pending} onClick={() => dialog.current?.close()}>
              Vazgeç
            </Button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
