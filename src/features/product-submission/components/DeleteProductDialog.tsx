"use client";

import { startTransition, useActionState, useId, useRef } from "react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import type { FormState } from "@/shared/result";
import type { ProductStatus } from "@/shared/product-status";
import { canDeleteProduct } from "../delete-rules";

const INITIAL_STATE: FormState = {};

/**
 * "Sil" düğmesi ve ürün adını gösteren onay penceresi (AC-1.1.4-01/02).
 * Düğme yalnızca Taslak durumunda ve Ürün Sahibi'ne görünür; bu yalnızca arayüz kolaylığıdır,
 * yetki sunucuda denetlenir. Vazgeç ve Esc hiçbir şeyi çağırmaz, kayıt değişmez.
 * Sunucu işlemi prop olarak gelir (saf bileşen); başarıda action yönlendirir, hata burada gösterilir.
 */
export function DeleteProductDialog({
  productName,
  status,
  isOwner,
  action,
}: {
  /** Taslakta ad henüz boş olabilir (şema: nullable). */
  productName: string | null;
  status: ProductStatus;
  isOwner: boolean;
  action: () => Promise<FormState>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [state, formAction, pending] = useActionState(action, INITIAL_STATE);

  if (!canDeleteProduct(status, isOwner)) return null;

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()}>
        Sil
      </button>
      {/* display veren sınıf (stack) <dialog>'a verilmez: kapalıyken tarayıcının gizlemesini bozar. */}
      <dialog ref={dialog} aria-labelledby={titleId}>
        <div className="stack">
          <h2 id={titleId}>Taslağı sil</h2>
          <p>
            “{productName?.trim() || "Adsız taslak"}” taslağını silmek istiyor musunuz? Silinen ürün
            Ürünlerim listesinden kalkar.
          </p>
          {state.error ? <ErrorMessage message={state.error} /> : null}
          <button type="button" disabled={pending} onClick={() => dialog.current?.close()}>
            Vazgeç
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => startTransition(() => formAction())}
          >
            {pending ? "Siliniyor…" : "Taslağı sil"}
          </button>
        </div>
      </dialog>
    </>
  );
}
