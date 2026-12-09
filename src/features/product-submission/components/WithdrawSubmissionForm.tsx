"use client";

import { startTransition, useActionState, useId, useRef } from "react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { SUBMISSION_VERSION_FIELDS, type SubmitProductState } from "../submission-checklist";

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
        <button type="button" onClick={() => dialog.current?.showModal()}>
          Başvuruyu Geri Çek
        </button>
      </div>
      {/* display veren sınıf (stack) <dialog>'a verilmez: kapalıyken tarayıcının gizlemesini bozar. */}
      <dialog ref={dialog} aria-labelledby={titleId}>
        <div className="stack">
          <h2 id={titleId}>Başvuruyu geri çek</h2>
          <p>
            Başvuru geri çekilirse ürün inceleme kuyruğundan çıkar ve düzenlemeye açılır. İlk
            başvuruysa Taslak durumuna, daha önce yayından kaldırılmışsa Yayından Kaldırıldı
            durumuna döner.
          </p>
          {state.error ? <ErrorMessage message={state.error} /> : null}
          <button type="button" disabled={pending} onClick={() => dialog.current?.close()}>
            Vazgeç
          </button>
          <button type="button" disabled={pending} onClick={confirm}>
            {pending ? "Geri çekiliyor…" : "Başvuruyu geri çek"}
          </button>
        </div>
      </dialog>
    </>
  );
}
