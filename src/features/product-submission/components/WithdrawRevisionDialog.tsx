"use client";

import { startTransition, useActionState, useId, useRef } from "react";
import type { FormState } from "@/shared/result";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import { REVISION_VERSION_FIELDS } from "../revision-schemas";
import dialogStyles from "@/shared/ui/dialog.module.css";

const INITIAL_STATE: FormState = {};

/**
 * "Geri çek" düğmesi ve onay penceresi (T-006): incelemedeki güncellemeyi geri çeker
 * (pending → withdrawn, son durum). Geri çekilen güncellemenin değişiklikleri taşınmaz; yeni
 * güncelleme yayındaki değerlerle başlar. Vazgeç ve Esc hiçbir şeyi çağırmaz. Kalıp:
 * DeleteProductDialog. Başarıda sunucu sayfayı yeniler; hata (ör. aynı anda karar verildi) burada.
 */
export function WithdrawRevisionDialog({
  productId,
  revisionId,
  action,
}: {
  productId: string;
  revisionId: string;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [state, formAction, pending] = useActionState(action, INITIAL_STATE);

  function withdraw() {
    const formData = new FormData();
    formData.set(REVISION_VERSION_FIELDS.productId, productId);
    formData.set(REVISION_VERSION_FIELDS.revisionId, revisionId);
    startTransition(() => formAction(formData));
  }

  return (
    <>
      <div>
        <Button variant="text" onClick={() => dialog.current?.showModal()}>
          Geri çek
        </Button>
      </div>
      {/* display veren sınıf (stack) <dialog>'a verilmez: kapalıyken tarayıcının gizlemesini bozar. */}
      <dialog ref={dialog} aria-labelledby={titleId} className={dialogStyles.dialog}>
        <div className={dialogStyles.body}>
          <h2 id={titleId}>Güncellemeyi geri çek</h2>
          <p>
            İncelemedeki güncelleme geri çekilir ve kapanır; içindeki değişiklikler saklanmaz. Yeni
            bir güncelleme yayındaki bilgilerle başlar. Vitrindeki ürün değişmez.
          </p>
          {state.error ? <ErrorMessage message={state.error} /> : null}
          <div className={form.actions}>
            <Button variant="primary" disabled={pending} onClick={withdraw}>
              {pending ? "Geri çekiliyor…" : "Güncellemeyi geri çek"}
            </Button>
            <Button variant="text" disabled={pending} onClick={() => dialog.current?.close()}>
              Vazgeç
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
