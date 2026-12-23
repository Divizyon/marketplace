"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import layout from "@/shared/ui/layout.module.css";
import { Notice } from "@/shared/ui/Notice";
import { REVISION_VERSION_FIELDS } from "../revision-schemas";
import type { MaturityActionState } from "../revision-types";
import type { MaturityOption } from "../types";
import { MaturityField } from "./MaturityField";

const INITIAL_STATE: MaturityActionState = {};

/**
 * Yayındaki üründe olgunluk seviyesi (US-1.4.1, T-006): incelemeye gitmez, kaydedilince hemen
 * yansır. Seçim ve "Yayında" kuralı (AC-1.4.1-02) taslak formundakiyle aynıdır (MaturityField);
 * seviye isteğe bağlıdır, "Seçimi kaldır" ile boşaltılabilir. "Olgunluğu kaydet" seçim kayıtlı
 * değerden farklı değilse pasiftir. Kural sunucuda da aranır (setPublishedMaturity).
 *
 * Kayıt ürünün `updated_at`'ine koşulludur (Ö-2): sürüm gizli alanda taşınır, başarıda dönen yeni
 * sürümle güncellenir; böylece aynı ekrandan arka arkaya kayıt çakışma vermez.
 */
export function PublishedMaturityControl({
  productId,
  productUpdatedAt,
  options,
  maturity,
  hasLiveEligibleLink,
  hasValidVideo = false,
  unit = null,
  action,
}: {
  productId: string;
  /** Ürünün `updated_at`'i; olgunluk kaydı buna koşulludur. */
  productUpdatedAt: string;
  options: MaturityOption[];
  /** Kayıtlı seviye kodu; yoksa `null`. */
  maturity: string | null;
  hasLiveEligibleLink: boolean;
  /** Kayıtlı geçerli tanıtım videosu var mı (T-157). */
  hasValidVideo?: boolean;
  /** Yayındaki kategorinin birimi; verilmezse Yazılım. */
  unit?: string | null;
  action: (prev: MaturityActionState, formData: FormData) => Promise<MaturityActionState>;
}) {
  const [state, formAction, pending] = useActionState(action, INITIAL_STATE);
  const [saved, setSaved] = useState(maturity ?? "");
  const [version, setVersion] = useState(productUpdatedAt);
  const [selected, setSelected] = useState(maturity ?? "");
  // Gönderilen seçim; başarı yanıtında kayıtlı değer olur.
  const [submitted, setSubmitted] = useState(saved);
  // Seçim değişince eski sonuç mesajı ve hata gizlenir.
  const [editedSinceSubmit, setEditedSinceSubmit] = useState(false);
  const [seenState, setSeenState] = useState(state);
  if (seenState !== state) {
    setSeenState(state);
    if (state.success) {
      setSaved(submitted);
      if (state.updatedAt) setVersion(state.updatedAt);
    }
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
    <form onSubmit={handleSubmit} className={form.form} noValidate>
      <h2>Olgunluk seviyesi</h2>
      <p className={layout.muted}>Olgunluk seviyesi incelemeye gitmez; kaydedince hemen yansır.</p>
      {showResult && state.error ? <ErrorMessage message={state.error} /> : null}
      {showResult && state.success ? (
        <Notice tone="success" role="status" title="Olgunluk seviyesi kaydedildi." />
      ) : null}
      <input type="hidden" name={REVISION_VERSION_FIELDS.productId} value={productId} readOnly />
      <input
        type="hidden"
        name={REVISION_VERSION_FIELDS.productUpdatedAt}
        value={version}
        readOnly
      />
      <MaturityField
        options={options}
        value={selected}
        onValueChange={(next) => {
          setSelected(next);
          setEditedSinceSubmit(true);
        }}
        hasLiveEligibleLink={hasLiveEligibleLink}
        hasValidVideo={hasValidVideo}
        unit={unit}
        error={showResult ? state.fieldErrors?.maturity : undefined}
      />
      <div className={form.actions}>
        <Button variant="secondary" type="submit" disabled={selected === saved || pending}>
          {pending ? "Kaydediliyor…" : "Olgunluğu kaydet"}
        </Button>
      </div>
    </form>
  );
}
