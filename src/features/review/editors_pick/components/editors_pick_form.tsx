"use client";

import { useActionState, useId } from "react";
import { INITIAL_FORM_STATE, type FormState } from "@/shared/result";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import { Notice } from "@/shared/ui/Notice";
import styles from "../../components/past_period_form.module.css";

/**
 * Editörün seçimi (T-137): Program Ekibi Yayında ürünü vitrin ana sayfasının en üstüne alır. Geçmiş
 * dönem formuyla aynı kalıp (seçim + kaydet).
 */
export function EditorsPickForm({
  isPick,
  action,
}: {
  isPick: boolean;
  action: (state: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, save, pending] = useActionState(action, INITIAL_FORM_STATE);
  const fieldId = useId();
  const helpId = useId();

  return (
    <form action={save} className={styles.form}>
      <div className={form.field}>
        <label htmlFor={fieldId}>Editörün seçimi</label>
        <select
          key={String(isPick)}
          id={fieldId}
          name="is_editors_pick"
          defaultValue={String(isPick)}
          aria-describedby={helpId}
          disabled={pending}
        >
          <option value="false">Hayır</option>
          <option value="true">Evet</option>
        </select>
        <p className={form.help} id={helpId}>
          Editörün seçtikleri vitrin ana sayfasında en üstte görünür.
        </p>
      </div>
      <div className={form.actions}>
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Kaydediliyor…" : "Editörün seçimini kaydet"}
        </Button>
      </div>
      {state.error && <ErrorMessage message={state.error} />}
      {state.success && <Notice tone="success" role="status" title="Editörün seçimi kaydedildi." />}
    </form>
  );
}
