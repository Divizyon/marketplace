"use client";

import { useActionState, useId } from "react";
import { INITIAL_FORM_STATE, type FormState } from "@/shared/result";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import { Notice } from "@/shared/ui/Notice";
import styles from "./past_period_form.module.css";

export function PastPeriodForm({
  isMarked,
  publishedBeforeProgram,
  action,
}: {
  isMarked: boolean;
  publishedBeforeProgram: boolean;
  action: (state: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, save, pending] = useActionState(action, INITIAL_FORM_STATE);
  const fieldId = useId();
  const explanationId = useId();

  return (
    <form action={save} className={styles.form}>
      <div className={form.field}>
        <label htmlFor={fieldId}>Geçmiş dönem ürünü</label>
        <select
          key={String(isMarked)}
          id={fieldId}
          name="is_past_period"
          defaultValue={String(isMarked)}
          aria-describedby={publishedBeforeProgram ? explanationId : undefined}
          disabled={pending}
        >
          <option value="false">Hayır</option>
          <option value="true">Evet</option>
        </select>
        {publishedBeforeProgram && (
          <p className={form.help} id={explanationId}>
            İlk yayın program başlangıcından önce. Tarih kuralı bu ürünü yayın sayımının dışında
            tutar.
          </p>
        )}
      </div>
      <div className={form.actions}>
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Kaydediliyor…" : "Geçmiş dönem işaretini kaydet"}
        </Button>
      </div>
      {state.error && <ErrorMessage message={state.error} />}
      {state.success && (
        <Notice tone="success" role="status" title="Geçmiş dönem işareti kaydedildi." />
      )}
    </form>
  );
}
