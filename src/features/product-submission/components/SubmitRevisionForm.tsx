"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { unstable_rethrow } from "next/navigation";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import { REVISION_VERSION_FIELDS } from "../revision-schemas";
import type { RevisionActionState, RevisionVersion } from "../revision-types";
import { isNetworkError } from "../useDraftAutosave";

const INITIAL_STATE: RevisionActionState = {};

export const SUBMIT_REVISION_MESSAGES = {
  network: "Güncelleme incelemeye gönderilemedi. Bağlantınızı kontrol edip tekrar deneyin.",
  unexpected: "Güncelleme şu an incelemeye gönderilemedi. Lütfen tekrar deneyin.",
} as const;

/**
 * "İncelemeye Gönder" (T-006 · AC-1.1.5-03): kaydedilmiş taslak revizyonu Program Ekibi'ne
 * gönderir. Ürün formundan ayrı bir formdur; yalnızca kaydedilmiş revizyon gönderilir.
 * Pasif: revizyon yok, kayıtlı değişiklik yok ya da kaydedilmemiş değişiklik var. Bu yalnızca
 * arayüz kolaylığıdır; koşullar sunucuda da denetlenir (submitRevision). Başarıda sunucu sayfayı
 * yeniler, ekran "Güncelleme incelemede" görünümüne geçer.
 *
 * Bağlantı kesikken ya da istek ağda düşerken (AC-1.1.5-06 · TS-F1.1-062) action fırlatmaz,
 * formda anlaşılır bir hata döner; taslak kaydındaki yaklaşımın aynısı (useDraftAutosave).
 * İstek sunucuya ulaşmadığından vitrindeki onaylı sürüm değişmez.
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
  async function submitSafely(prev: RevisionActionState, formData: FormData) {
    if (!navigator.onLine) return { error: SUBMIT_REVISION_MESSAGES.network };
    try {
      return await action(prev, formData);
    } catch (error) {
      // Oturum düşünce sunucunun yönlendirmesi istemcide bu promise'i reddeder; Next'e bırakılır.
      unstable_rethrow(error);
      return {
        error: isNetworkError(error)
          ? SUBMIT_REVISION_MESSAGES.network
          : SUBMIT_REVISION_MESSAGES.unexpected,
      };
    }
  }
  const [state, formAction, pending] = useActionState(submitSafely, INITIAL_STATE);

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
    <form onSubmit={handleSubmit} className={form.form} noValidate>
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
        <p id="submit-revision-reason" className={form.help}>
          {reason}
        </p>
      ) : null}
      <div className={form.actions}>
        <Button
          variant="primary"
          type="submit"
          disabled={reason !== null || pending}
          aria-describedby={reason ? "submit-revision-reason" : undefined}
        >
          {pending ? "Gönderiliyor…" : "İncelemeye Gönder"}
        </Button>
      </div>
    </form>
  );
}
