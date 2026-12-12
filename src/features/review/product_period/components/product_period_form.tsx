"use client";

import { useActionState, useId } from "react";
import type { PeriodOption } from "@/shared/periods/types";
import { INITIAL_FORM_STATE, type FormState } from "@/shared/result";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import { Notice } from "@/shared/ui/Notice";
import styles from "../../components/past_period_form.module.css";
import { NO_PERIOD_LABEL, PERIOD_MESSAGES } from "../messages";

export const PERIOD_FORM_HINT =
  "İncelemesiz kaydedilir; vitrine ve ürün ekibinin ekranına hemen yansır.";

/**
 * Ürünün dönemi (T-092 · US-6.3.1 · AC-6.3.1-03): Program Ekibi tanımlı listeden seçer ya da dönemi
 * boşaltır. Geçmiş dönem işareti formuyla aynı kalıp (`past_period_form.tsx`). `action` ürün id'si
 * ve sürümüyle bağlı gelir; kayıttan sonra sayfa yenilenir ve yeni sürümle yeniden bağlanır.
 */
export function ProductPeriodForm({
  periodId,
  periods,
  action,
}: {
  periodId: string | null;
  periods: readonly PeriodOption[];
  action: (state: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, save, pending] = useActionState(action, INITIAL_FORM_STATE);
  const fieldId = useId();
  const hintId = useId();

  return (
    <form action={save} className={styles.form}>
      <div className={form.field}>
        <label htmlFor={fieldId}>Dönem</label>
        <select
          key={periodId ?? ""}
          id={fieldId}
          name="period_id"
          defaultValue={periodId ?? ""}
          aria-describedby={hintId}
          disabled={pending}
        >
          <option value="">{NO_PERIOD_LABEL}</option>
          {periods.map((p) => (
            <option key={p.id} value={p.id}>
              {p.is_current ? `${p.name} (Güncel Dönem)` : p.name}
            </option>
          ))}
        </select>
        <p className={form.help} id={hintId}>
          {PERIOD_FORM_HINT}
        </p>
      </div>
      <div className={form.actions}>
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Kaydediliyor…" : "Dönemi kaydet"}
        </Button>
      </div>
      {state.error && <ErrorMessage message={state.error} />}
      {state.success && <Notice tone="success" role="status" title={PERIOD_MESSAGES.saved} />}
    </form>
  );
}
