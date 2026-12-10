"use client";

import { startTransition, useActionState, useEffect, type FormEvent } from "react";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import { SUBMISSION_VERSION_FIELDS, type SubmitProductState } from "../submission-checklist";
import { NOT_SUBMITTABLE_TEXT } from "./SubmissionChecklist";

const INITIAL_STATE: SubmitProductState = {};

/**
 * "İncelemeye Gönder" (T-014 · AC-1.5.2-01, 02). Ürün formundan ayrı bir formdur; yalnızca
 * kaydedilmiş taslak gönderilir (sunucu kayıtlı veriyi ve sürümü yeniden denetler).
 * Ürün ekibindeki herkese görünür. Pasif: listede eksik var, kaydedilmemiş değişiklik var ya da
 * görseller yükleniyor. Bu yalnızca arayüz kolaylığıdır; koşullar sunucuda da denetlenir.
 * Gönderim sürerken buton pasiftir (mükerrer tıklama).
 *
 * Sunucunun döndürdüğü alan hataları `onResult` ile düzenleme ekranına iletilir (kırmızı çerçeve).
 */
export function SubmitProductForm({
  productId,
  resubmit = false,
  updatedAt,
  submittable,
  unsavedChanges,
  uploading,
  action,
  onResult,
}: {
  productId: string;
  /** Yayından Kaldırıldı ürün: düğme "Tekrar İncelemeye Gönder" (AC-2.5.2-02). */
  resubmit?: boolean;
  /** Kayıtlı sürüm (son "Taslak Kaydet"ten). */
  updatedAt: string;
  submittable: boolean;
  unsavedChanges: boolean;
  uploading: boolean;
  action: (prev: SubmitProductState, formData: FormData) => Promise<SubmitProductState>;
  onResult?: (state: SubmitProductState) => void;
}) {
  const [state, formAction, pending] = useActionState(action, INITIAL_STATE);

  useEffect(() => {
    if (state !== INITIAL_STATE) onResult?.(state);
  }, [state, onResult]);

  const label = resubmit ? "Tekrar İncelemeye Gönder" : "İncelemeye Gönder";
  const reason = !submittable
    ? NOT_SUBMITTABLE_TEXT
    : uploading
      ? "Görseller yüklenirken gönderilemez. Yükleme bitince gönderebilirsiniz."
      : unsavedChanges
        ? "Kaydedilmemiş değişiklikler var. Göndermeden önce taslağı kaydedin."
        : null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reason !== null || pending) return;
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={handleSubmit} className={form.form} noValidate>
      <h2>{label}</h2>
      {state.error ? <ErrorMessage message={state.error} /> : null}
      {state.failed && state.failed.length > 0 ? (
        <ul>
          {state.failed.map((item) => (
            <li key={item.id}>
              {item.label}
              {item.message ? `: ${item.message}` : null}
            </li>
          ))}
        </ul>
      ) : null}
      <input type="hidden" name={SUBMISSION_VERSION_FIELDS.id} value={productId} readOnly />
      <input type="hidden" name={SUBMISSION_VERSION_FIELDS.updatedAt} value={updatedAt} readOnly />
      {reason ? (
        <p id="submit-product-reason" className={form.help}>
          {reason}
        </p>
      ) : null}
      <div className={form.actions}>
        <Button
          variant="primary"
          type="submit"
          disabled={reason !== null || pending}
          aria-describedby={reason ? "submit-product-reason" : undefined}
        >
          {pending ? "Gönderiliyor…" : label}
        </Button>
      </div>
    </form>
  );
}
