"use client";

import { startTransition, useActionState, useId, useRef } from "react";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import { SUBMISSION_VERSION_FIELDS, type SubmitProductState } from "../submission-checklist";
import dialogStyles from "@/shared/ui/dialog.module.css";

const INITIAL_STATE: SubmitProductState = {};

/**
 * "Başvuruyu Geri Çek" ve onay penceresi (T-014 · AC-1.5.2-05). Ürün ekibindeki herkese görünür;
 * yetki ve durum sunucuda denetlenir. Vazgeç ve Esc hiçbir şeyi çağırmaz. Başarıda ve "bu arada
 * sonuçlandı" durumunda (AC-1.5.2-06) action sayfayı güncel durumla yeniden açar; diğer hatalar
 * burada gösterilir. Geri çekme sürerken düğmeler pasiftir (mükerrer tıklama).
 */
export function WithdrawSubmissionForm({
  productId,
  updatedAt,
  action,
}: {
  productId: string;
  /** Sayfanın DB'den okuduğu `updated_at` metni; aynen iletilir. */
  updatedAt: string;
  action: (prev: SubmitProductState, formData: FormData) => Promise<SubmitProductState>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [state, formAction, pending] = useActionState(action, INITIAL_STATE);

  function confirm() {
    const formData = new FormData();
    formData.set(SUBMISSION_VERSION_FIELDS.id, productId);
    formData.set(SUBMISSION_VERSION_FIELDS.updatedAt, updatedAt);
    startTransition(() => formAction(formData));
  }

  return (
    <>
      <div>
        <Button variant="text" onClick={() => dialog.current?.showModal()}>
          Başvuruyu Geri Çek
        </Button>
      </div>
      {/* display veren sınıf (stack) <dialog>'a verilmez: kapalıyken tarayıcının gizlemesini bozar. */}
      <dialog ref={dialog} aria-labelledby={titleId} className={dialogStyles.dialog}>
        <div className={dialogStyles.body}>
          <h2 id={titleId}>Başvuruyu geri çek</h2>
          <p>
            Başvuru geri çekilirse ürün inceleme kuyruğundan çıkar ve düzenlemeye açılır. İlk
            başvuruysa Taslak durumuna, daha önce yayından kaldırılmışsa Yayından Kaldırıldı
            durumuna döner.
          </p>
          {state.error ? <ErrorMessage message={state.error} /> : null}
          <div className={form.actions}>
            <Button variant="primary" disabled={pending} onClick={confirm}>
              {pending ? "Geri çekiliyor…" : "Başvuruyu geri çek"}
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
