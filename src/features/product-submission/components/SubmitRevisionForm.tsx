"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { REVISION_VERSION_FIELDS } from "../revision-schemas";
import type { RevisionActionState, RevisionVersion } from "../revision-types";

const INITIAL_STATE: RevisionActionState = {};

/**
 * "İncelemeye Gönder" (T-006 · AC-1.1.5-03): kaydedilmiş taslak revizyonu Program Ekibi'ne
 * gönderir. Ürün formundan ayrı bir formdur; yalnızca kaydedilmiş revizyon gönderilir.
 * Pasif: revizyon yok, kayıtlı değişiklik yok ya da kaydedilmemiş değişiklik var. Bu yalnızca
 * arayüz kolaylığıdır; koşullar sunucuda da denetlenir (submitRevision). Başarıda sunucu sayfayı
 * yeniler, ekran "Güncelleme incelemede" görünümüne geçer.
 */
export function SubmitRevisionForm({
  productId,
  revision,
  unsavedChanges,
  action,
}: {
  productId: string;
  revision: (RevisionVersion & { hasChanges: boolean }) | null;
  unsavedChanges: boolean;
  action: (prev: RevisionActionState, formData: FormData) => Promise<RevisionActionState>;
}) {
  const [state, formAction, pending] = useActionState(action, INITIAL_STATE);

  const reason = !revision?.hasChanges
    ? "Gönderilecek kayıtlı bir değişiklik yok. Önce değişikliklerinizi kaydedin."
    : unsavedChanges
      ? "Kaydedilmemiş değişiklikler var. Göndermeden önce kaydedin."
      : null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={handleSubmit} className="stack" style={{ maxWidth: "40rem" }} noValidate>
      {state.error ? <ErrorMessage message={state.error} /> : null}
      <input type="hidden" name={REVISION_VERSION_FIELDS.productId} value={productId} readOnly />
      <input
        type="hidden"
        name={REVISION_VERSION_FIELDS.revisionId}
        value={revision?.id ?? ""}
        readOnly
      />
      <input
        type="hidden"
        name={REVISION_VERSION_FIELDS.revisionUpdatedAt}
        value={revision?.updated_at ?? ""}
        readOnly
      />
      {reason ? (
        <p id="submit-revision-reason" className="muted">
          {reason}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={reason !== null || pending}
        aria-describedby={reason ? "submit-revision-reason" : undefined}
        style={{ alignSelf: "flex-start" }}
      >
        {pending ? "Gönderiliyor…" : "İncelemeye Gönder"}
      </button>
    </form>
  );
}
