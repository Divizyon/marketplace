"use client";

import { useActionState, useId, useState } from "react";
import { INITIAL_FORM_STATE } from "@/shared/result";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import { TextField } from "@/shared/ui/TextField";
import { WarningIcon } from "@/shared/ui/icons";
import { BIO_MAX, HEADLINE_MAX } from "../schemas";
import type { ProfileAbout, SetProfileAboutAction } from "../types";

/**
 * Profil sahibinin kısa başlığı ve Hakkında yazısı (AC-7.1.1-02, T-194). Alanlar denetimlidir:
 * React gönderimden sonra formu sıfırlasa da hata olursa yazılan metin kaybolmaz.
 */
export function ProfileAboutForm({
  about,
  action,
}: {
  about: ProfileAbout;
  action: SetProfileAboutAction;
}) {
  const id = useId();
  const [state, submit, pending] = useActionState(action, INITIAL_FORM_STATE);
  const [headline, setHeadline] = useState(about.headline ?? "");
  const [bio, setBio] = useState(about.bio ?? "");
  const bio_error = state.fieldErrors?.bio;

  return (
    <form
      action={submit}
      className={form.form}
      onSubmit={(event) => {
        if (pending) event.preventDefault();
      }}
    >
      <TextField
        id={`${id}-headline`}
        name="headline"
        label="Kısa başlık"
        help="Adının altında görünür. Örnek: Karakter animatörü"
        maxLength={HEADLINE_MAX}
        value={headline}
        onChange={(event) => setHeadline(event.target.value)}
        error={state.fieldErrors?.headline}
      />
      <div className={form.field}>
        <label htmlFor={`${id}-bio`}>Hakkında</label>
        <textarea
          id={`${id}-bio`}
          name="bio"
          rows={4}
          maxLength={BIO_MAX}
          value={bio}
          onChange={(event) => setBio(event.target.value)}
          aria-invalid={bio_error ? true : undefined}
          aria-describedby={`${id}-bio-help`}
        />
        {bio_error ? (
          <p id={`${id}-bio-help`} className={form.error}>
            <WarningIcon size={16} />
            <span>{bio_error}</span>
          </p>
        ) : (
          <p id={`${id}-bio-help`} className={form.help}>
            {bio.length} / {BIO_MAX} karakter
          </p>
        )}
      </div>
      <div>
        <Button type="submit" aria-disabled={pending}>
          Kaydet
        </Button>
      </div>
      <p role="status" className={form.help}>
        {pending ? "Kaydediliyor…" : state.success ? "Tanıtımın kaydedildi." : null}
      </p>
      {state.error && !pending ? <ErrorMessage message={state.error} /> : null}
    </form>
  );
}
