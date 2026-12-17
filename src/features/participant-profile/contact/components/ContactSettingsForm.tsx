"use client";

import { startTransition, useActionState, useId, useOptimistic, type ChangeEvent } from "react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import {
  type ContactEnabledState,
  type SetContactRequestsEnabledAction,
} from "../types";

const INITIAL_STATE: ContactEnabledState = {};

/**
 * "İletişim isteği alabilirim" ayarı (T-115 · AC-7.2.3-01). Varsayılan olarak kapalıdır.
 */
export function ContactSettingsForm({
  accepts_contact_requests,
  is_public,
  action,
}: {
  accepts_contact_requests: boolean;
  is_public: boolean;
  action: SetContactRequestsEnabledAction;
}) {
  const checkboxId = useId();
  const helpId = useId();
  const [state, submit, pending] = useActionState(action, INITIAL_STATE);
  const [enabled, setOptimisticEnabled] = useOptimistic(accepts_contact_requests);

  function onChange(event: ChangeEvent<HTMLInputElement>) {
    if (pending) return;
    const next = event.target.checked;
    const fd = new FormData();
    fd.set("accepts_contact_requests", String(next));
    startTransition(() => {
      setOptimisticEnabled(next);
      submit(fd);
    });
  }

  return (
    <div className={form.form}>
      <div className={form.field}>
        <label htmlFor={checkboxId} className={form.check}>
          <input
            id={checkboxId}
            type="checkbox"
            name="accepts_contact_requests"
            checked={enabled}
            aria-disabled={pending}
            aria-describedby={helpId}
            onChange={onChange}
          />
          İletişim isteği alabilirim
        </label>
        <p id={helpId} className={form.help}>
          {!is_public
            ? "Profilin şu an kapalı. Bu ayar yalnızca profilin herkese açıkken geçerlidir."
            : enabled
              ? "Profilinde “İletişime geç” formu görünür; e-posta adresin ziyaretçilere gösterilmez."
              : "Kapalıyken profilinde iletişim formu görünmez."}
        </p>
        <p role="status" className={form.help}>
          {pending
            ? "Kaydediliyor…"
            : state.success
              ? state.accepts_contact_requests
                ? "İletişim istekleri açıldı."
                : "İletişim istekleri kapatıldı."
              : null}
        </p>
        {state.error ? <ErrorMessage message={state.error} /> : null}
      </div>
    </div>
  );
}
