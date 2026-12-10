"use client";

import { useActionState, useId } from "react";
import { INITIAL_FORM_STATE, type FormState } from "@/shared/result";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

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
    <form action={save} className="card stack">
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
        <p className="muted" id={explanationId}>
          İlk yayın program başlangıcından önce. Tarih kuralı bu ürünü yayın sayımının dışında
          tutar.
        </p>
      )}
      <div>
        <button type="submit" disabled={pending}>
          {pending ? "Kaydediliyor…" : "Geçmiş dönem işaretini kaydet"}
        </button>
      </div>
      {state.error && <ErrorMessage message={state.error} />}
      {state.success && <p role="status">Geçmiş dönem işareti kaydedildi.</p>}
    </form>
  );
}
