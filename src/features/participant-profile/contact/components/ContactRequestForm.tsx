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

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          callback: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
        },
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

const TURNSTILE_SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const INITIAL_STATE: ContactRequestFormState = {};

/**
 * Herkese açık profilde "İletişime geç" formu (T-115 · AC-7.2.3-02/03).
 * Katılımcının e-posta adresi bu bileşene hiç gelmez ve HTML'de yer almaz.
 */
export function ContactRequestForm({
  recipient_id,
  recipient_name,
  action,
  site_key = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
}: {
  recipient_id: string;
  recipient_name: string;
  action: SendContactRequestAction;
  site_key?: string | undefined;
}) {
  const [state, submit, pending] = useActionState(action, INITIAL_STATE);
  const [message, setMessage] = useState("");
  const [token, setToken] = useState("");
  const widgetRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const nameId = useId();
  const emailId = useId();
  const messageId = useId();
  const trimmedSiteKey = site_key?.trim() ?? "";
  const hasSiteKey = trimmedSiteKey.length > 0;

  useEffect(() => {
    if (!trimmedSiteKey || !widgetRef.current) return;

    let cancelled = false;

    const mountWidget = () => {
      if (cancelled || !widgetRef.current || !window.turnstile || widgetIdRef.current) return;
      widgetIdRef.current = window.turnstile.render(widgetRef.current, {
        sitekey: trimmedSiteKey,
        callback: (value) => setToken(value),
        "expired-callback": () => setToken(""),
        "error-callback": () => setToken(""),
      });
    };

    if (window.turnstile) {
      mountWidget();
    } else {
      const existing = document.querySelector<HTMLScriptElement>(
        `script[src="${TURNSTILE_SCRIPT_SRC}"]`,
      );
      if (existing) {
        existing.addEventListener("load", mountWidget);
      } else {
        const script = document.createElement("script");
        script.src = TURNSTILE_SCRIPT_SRC;
        script.async = true;
        script.defer = true;
        script.addEventListener("load", mountWidget);
        document.head.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [trimmedSiteKey]);

  useEffect(() => {
    if (state.sent) {
      formRef.current?.reset();
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMessage("");
      setToken("");
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.reset(widgetIdRef.current);
      }
    } else if (state.error) {
      setToken("");
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.reset(widgetIdRef.current);
      }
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
        <input type="hidden" name="turnstile_token" value={token} />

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

        {hasSiteKey ? (
          <div ref={widgetRef} className={styles.turnstile} aria-label="Bot doğrulaması" />
        ) : (
          <Notice tone="info">
            Bot doğrulaması şu an kullanılamıyor, daha sonra tekrar dene.
          </Notice>
        )}

        <div className={form.actions}>
          <Button type="submit" disabled={pending || !hasSiteKey}>
            {pending ? "Gönderiliyor…" : "İstek gönder"}
          </Button>
        </div>
      </form>
    </section>
  );
}
