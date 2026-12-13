"use client";

import { useActionState } from "react";
import type { PeriodOption } from "@/shared/periods/types";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Notice } from "@/shared/ui/Notice";
import form from "@/shared/ui/form.module.css";
import type { TeamFormAction, TeamFormState } from "../types";
import { TeamFields } from "./TeamFields";

const INITIAL: TeamFormState = {};

/**
 * Yeni ekip ekleme formu (T-089 · AC-6.2.2-01).
 * Aynı Türkçe adla kayıtlı ekip varsa mevcut ekibi gösterir; hata durumunda girilenler korunur.
 */
export function CreateTeamForm({
  periods,
  action,
}: {
  periods: PeriodOption[];
  action: TeamFormAction;
}) {
  const [state, submit, pending] = useActionState(action, INITIAL);
  const form_key = state.values ? JSON.stringify(state.values) : "empty";

  return (
    <form key={form_key} action={submit} className={form.form} noValidate>
      <TeamFields id_prefix="new-team" periods={periods} state={state} />
      {state.existing_team ? (
        <Notice
          tone="info"
          role="status"
          title={`Bu adla kayıtlı bir ekip zaten var: ${state.existing_team.name}`}
        >
          {state.existing_team.is_active !== undefined ? (
            <p>
              Mevcut durum: {state.existing_team.is_active ? "Aktif" : "Pasif"}. Aşağıdaki listeden
              bu ekibi düzenleyebilirsin.
            </p>
          ) : (
            <p>Aşağıdaki listeden mevcut ekibi düzenleyebilirsin.</p>
          )}
        </Notice>
      ) : null}
      {state.error ? <ErrorMessage message={state.error} /> : null}
      {state.success ? <Notice tone="success" title="Ekip eklendi." role="status" /> : null}
      <div className={form.actions}>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Ekleniyor…" : "Ekip ekle"}
        </Button>
      </div>
    </form>
  );
}
