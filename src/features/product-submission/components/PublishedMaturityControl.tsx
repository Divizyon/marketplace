"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import type { FormState } from "@/shared/result";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { REVISION_VERSION_FIELDS } from "../revision-schemas";
import type { MaturityOption } from "../types";
import { MaturityField } from "./MaturityField";

const INITIAL_STATE: FormState = {};

/**
 * Yayındaki üründe olgunluk seviyesi (US-1.4.1, T-006): incelemeye gitmez, kaydedilince hemen
 * yansır. Seçim ve "Yayında" kuralı (AC-1.4.1-02) taslak formundakiyle aynıdır (MaturityField);
 * seviye isteğe bağlıdır, "Seçimi kaldır" ile boşaltılabilir. "Olgunluğu kaydet" seçim kayıtlı
 * değerden farklı değilse pasiftir. Kural sunucuda da aranır (setPublishedMaturity).
 */
export function PublishedMaturityControl({
  productId,
  options,
  maturity,
  hasLiveEligibleLink,
  action,
}: {
  productId: string;
  options: MaturityOption[];
  /** Kayıtlı seviye kodu; yoksa `null`. */
  maturity: string | null;
  hasLiveEligibleLink: boolean;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, formAction, pending] = useActionState(action, INITIAL_STATE);
  const [saved, setSaved] = useState(maturity ?? "");
  const [selected, setSelected] = useState(maturity ?? "");
  // Gönderilen seçim; başarı yanıtında kayıtlı değer olur.
  const [submitted, setSubmitted] = useState(saved);
  // Seçim değişince eski sonuç mesajı ve hata gizlenir.
  const [editedSinceSubmit, setEditedSinceSubmit] = useState(false);
  const [seenState, setSeenState] = useState(state);
  if (seenState !== state) {
    setSeenState(state);
    if (state.success) setSaved(submitted);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setSubmitted(selected);
    setEditedSinceSubmit(false);
    startTransition(() => formAction(formData));
  }

  const showResult = !editedSinceSubmit;

  return (
    <form onSubmit={handleSubmit} className="stack" style={{ maxWidth: "40rem" }} noValidate>
      <h2>Olgunluk seviyesi</h2>
      <p className="muted">Olgunluk seviyesi incelemeye gitmez; kaydedince hemen yansır.</p>
      {showResult && state.error ? <ErrorMessage message={state.error} /> : null}
      {showResult && state.success ? (
        <p role="status" className="muted">
          Olgunluk seviyesi kaydedildi.
        </p>
      ) : null}
      <input type="hidden" name={REVISION_VERSION_FIELDS.productId} value={productId} readOnly />
      <MaturityField
        options={options}
        value={selected}
        onValueChange={(next) => {
          setSelected(next);
          setEditedSinceSubmit(true);
        }}
        hasLiveEligibleLink={hasLiveEligibleLink}
        error={showResult ? state.fieldErrors?.maturity : undefined}
      />
      <button
        type="submit"
        disabled={selected === saved || pending}
        style={{ alignSelf: "flex-start" }}
      >
        {pending ? "Kaydediliyor…" : "Olgunluğu kaydet"}
      </button>
    </form>
  );
}
