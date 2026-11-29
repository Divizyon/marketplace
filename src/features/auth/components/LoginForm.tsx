"use client";

import { useActionState } from "react";
import { INITIAL_FORM_STATE } from "@/shared/result";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { TextField } from "@/shared/ui/TextField";
import { signIn } from "../actions";

export function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState(signIn, INITIAL_FORM_STATE);

  return (
    <form action={formAction} className="stack" style={{ maxWidth: "24rem" }}>
      {state.error ? <ErrorMessage message={state.error} /> : null}
      <input type="hidden" name="next" value={next} />
      <TextField
        label="E-posta"
        name="email"
        type="email"
        autoComplete="email"
        required
        error={state.fieldErrors?.email}
      />
      <TextField
        label="Şifre"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        error={state.fieldErrors?.password}
      />
      <button type="submit" disabled={pending}>
        {pending ? "Giriş yapılıyor…" : "Giriş yap"}
      </button>
    </form>
  );
}
