"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import styles from "@/shared/ui/dialog.module.css";
import form from "@/shared/ui/form.module.css";
import type { PeriodFormAction, PeriodFormState, PeriodFormValues } from "../types";
import { PeriodFields } from "./PeriodFields";

const INITIAL: PeriodFormState = {};

/**
 * Dönemin adını ve tarihlerini düzenler. Ürünlerin dönemi değişmez (ürün döneme kimlikle bağlı).
 * Eylem okunan sürüme (`updated_at`) bağlıdır; liste yenilenince bileşen yeni sürümle yeniden kurulur.
 */
export function EditPeriodDialog({
  period_id,
  initial,
  action,
}: {
  period_id: string;
  initial: PeriodFormValues;
  action: PeriodFormAction;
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
          <h2 id={title_id}>Dönemi düzenle</h2>
          <p>Ad ya da tarih değişse de bu döneme atanmış ürünlerin dönemi değişmez.</p>
          <PeriodFields id_prefix={`period-${period_id}`} state={state} initial={initial} />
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
