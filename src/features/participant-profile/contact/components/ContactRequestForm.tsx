"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Notice } from "@/shared/ui/Notice";
import form from "@/shared/ui/form.module.css";
import layout from "@/shared/ui/layout.module.css";
import {
  type ContactRequestFormState,
  type SendContactRequestAction,
} from "../types";
import { MESSAGE_MAX, SENDER_EMAIL_MAX, SENDER_NAME_MAX } from "../schemas";
import styles from "./ContactRequestForm.module.css";

const INITIAL_STATE: ContactRequestFormState = {};

/**
 * Herkese açık profilde "İletişime geç" formu (T-115 · AC-7.2.3-02/03).
 * Katılımcının e-posta adresi bu bileşene hiç gelmez ve HTML'de yer almaz.
 */
export function ContactRequestForm({
  recipient_id,
  recipient_name,
  action,
}: {
  recipient_id: string;
  recipient_name: string;
  action: SendContactRequestAction;
}) {
  const [state, submit, pending] = useActionState(action, INITIAL_STATE);
  const [message, setMessage] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  const nameId = useId();
  const emailId = useId();
  const messageId = useId();

  useEffect(() => {
    if (state.sent) {
      formRef.current?.reset();
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMessage("");
    }
  }, [state]);

  return (
    <section aria-labelledby="profile-contact-title" className={layout.stack}>
      <div className={layout.stack_tight}>
        <h2 id="profile-contact-title">İletişime geç</h2>
        <p className={layout.muted}>
          {recipient_name} ile iletişim kurmak için mesajını bırak. Mesajın doğrudan katılımcıya
          iletilir.
        </p>
      </div>

      {state.sent ? (
        <Notice tone="info">İletişim isteğin gönderildi.</Notice>
      ) : null}
      {state.error ? <ErrorMessage message={state.error} /> : null}

      <form ref={formRef} action={submit} className={form.form}>
        <input type="hidden" name="recipient_id" value={recipient_id} />

        <div className={form.field}>
          <label htmlFor={nameId} className={form.label}>
            Adın
          </label>
          <input
            id={nameId}
            name="sender_name"
            type="text"
            required
            maxLength={SENDER_NAME_MAX}
            className={form.input}
            autoComplete="name"
          />
        </div>

        <div className={form.field}>
          <label htmlFor={emailId} className={form.label}>
            E-posta adresin
          </label>
          <input
            id={emailId}
            name="sender_email"
            type="email"
            required
            maxLength={SENDER_EMAIL_MAX}
            className={form.input}
            autoComplete="email"
          />
        </div>

        <div className={form.field}>
          <label htmlFor={messageId} className={form.label}>
            Mesajın
          </label>
          <textarea
            id={messageId}
            name="message"
            required
            rows={4}
            maxLength={MESSAGE_MAX}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            className={form.textarea}
          />
          <p className={styles.counter} aria-live="polite">
            {message.length} / {MESSAGE_MAX.toLocaleString("tr-TR")}
          </p>
        </div>

        <div className={form.actions}>
          <Button type="submit" disabled={pending}>
            {pending ? "Gönderiliyor…" : "İstek gönder"}
          </Button>
        </div>
      </form>
    </section>
  );
}
