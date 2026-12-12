"use client";

import { useActionState } from "react";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Notice } from "@/shared/ui/Notice";
import form from "@/shared/ui/form.module.css";
import type { PeriodFormAction, PeriodFormState } from "../types";
import { PeriodFields } from "./PeriodFields";

const INITIAL: PeriodFormState = {};

/**
 * Yeni dönem formu (AC-6.3.2). Hata olursa girilenler korunur; başarıda form boşalır.
 * Gönderim sürerken düğme kapalıdır; mükerrer istek veritabanında `duplicate_name` alır.
 */
export function CreatePeriodForm({ action }: { action: PeriodFormAction }) {
  const [state, submit, pending] = useActionState(action, INITIAL);
  // Hatalı gönderimden sonra alanlar `values` ile yeniden kurulur; başarıda boş forma dönülür.
  const form_key = state.values ? JSON.stringify(state.values) : "empty";

  return (
    <form key={form_key} action={submit} className={form.form} noValidate>
      <PeriodFields id_prefix="new-period" state={state} />
      {state.error ? <ErrorMessage message={state.error} /> : null}
      {state.success ? <Notice tone="success" title="Dönem eklendi." role="status" /> : null}
      <div className={form.actions}>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Ekleniyor…" : "Dönem ekle"}
        </Button>
      </div>
    </form>
  );
}
