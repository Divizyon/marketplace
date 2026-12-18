"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import type { PeriodOption } from "@/shared/periods/types";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Notice } from "@/shared/ui/Notice";
import styles from "@/shared/ui/dialog.module.css";
import form from "@/shared/ui/form.module.css";
import type { TeamFormAction, TeamFormState, TeamFormValues } from "../types";
import { TeamFields } from "./TeamFields";

const INITIAL: TeamFormState = {};

/**
 * Ekip adını, durumunu ve dönemlerini düzenler (T-089 · AC-6.2.2-01/02/03).
 * Ad değiştiğinde bu ekibe bağlı tüm ürünlerde otomatik güncellenir.
 */
export function EditTeamDialog({
  team_id,
  periods,
  initial,
  action,
}: {
  team_id: string;
  periods: PeriodOption[];
  initial: TeamFormValues;
  action: TeamFormAction;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title_id = useId();
  const [state, submit, pending] = useActionState(action, INITIAL);

  useEffect(() => {
    if (state.success) dialog.current?.close();
  }, [state]);

  return (
    <>
      <Button variant="secondary" compact onClick={() => dialog.current?.showModal()}>
        Düzenle
      </Button>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby={title_id}
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <form action={submit} className={styles.body} noValidate>
          <h2 id={title_id}>Ekibi düzenle</h2>
          <p>Ekip adı değiştiğinde bu ekibe bağlı tüm ürünlerde yeni ad görünür.</p>
          <TeamFields
            id_prefix={`team-${team_id}`}
            periods={periods}
            state={state}
            initial={initial}
          />
          {state.existing_team ? (
            <Notice
              tone="info"
              role="status"
              title={`Bu adla kayıtlı başka bir ekip var: ${state.existing_team.name}`}
            />
          ) : null}
          {state.error ? <ErrorMessage message={state.error} /> : null}
          <div className={form.actions}>
            <Button type="submit" variant="primary" disabled={pending}>
              {pending ? "Kaydediliyor…" : "Kaydet"}
            </Button>
            <Button variant="text" disabled={pending} onClick={() => dialog.current?.close()}>
              Vazgeç
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
