"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useOptimistic,
  useRef,
  type ChangeEvent,
} from "react";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Notice } from "@/shared/ui/Notice";
import dialog_styles from "@/shared/ui/dialog.module.css";
import form from "@/shared/ui/form.module.css";
import type {
  ProfileVisibilityData,
  ProfileVisibilityState,
  SetProfileVisibilityAction,
} from "../types";
import { ProfilePreview } from "./ProfilePreview";

/** AC-7.2.1-02 bilgilendirme metni (kabul kriterindeki metin). */
export const VISIBILITY_NOTICE = "Adın, ürünlerin ve rollerin herkese açık olacak.";

/**
 * Paylaşım kartı notu (PO kararı 17 Ara · AC-7.1.1-05 koşul 3): sosyal platformlar önizleme görselini
 * kendi tarafında saklar; profil kapansa ya da fotoğraf gizlense de bir süre görünebilir.
 */
export const SHARE_PREVIEW_NOTE = "Paylaştığın yerlerde önizleme bir süre o platformda kalabilir.";

const INITIAL_STATE: ProfileVisibilityState = {};

/**
 * "Profilim herkese açık olsun" seçeneği (T-109 · AC-7.2.1-01..04).
 * - Açmak: kutu hemen işaretlenmez; önce önizleme ve bilgilendirme penceresi açılır, onayla kaydedilir.
 * - Kapatmak: onay istemez, hemen kaydedilir.
 * Seçeneğin gerçek değeri sunucudan gelir (`data.is_public`); kayıt sürerken iyimser değer gösterilir,
 * hata olursa eski değere döner. Kayıt sürerken kontroller `disabled` değil `aria-disabled` olur:
 * klavye odağı kaybolmaz, ikinci gönderim olay işleyicisinde engellenir.
 */
export function ProfileVisibilityForm({
  data,
  action,
}: {
  data: ProfileVisibilityData;
  action: SetProfileVisibilityAction;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const checkbox_id = useId();
  const help_id = useId();
  const title_id = useId();
  const [state, submit, pending] = useActionState(action, INITIAL_STATE);
  const [is_public, setOptimisticPublic] = useOptimistic(data.is_public);

  useEffect(() => {
    if (state.success && state.is_public) dialog.current?.close();
  }, [state]);

  function save(next: boolean) {
    if (pending) return;
    const form_data = new FormData();
    form_data.set("is_public", String(next));
    startTransition(() => {
      setOptimisticPublic(next);
      submit(form_data);
    });
  }

  function onChange(event: ChangeEvent<HTMLInputElement>) {
    if (pending) return;
    if (event.target.checked) {
      dialog.current?.showModal();
      return;
    }
    save(false);
  }

  // Açma denemesinin hatası pencerede, kapatma ve geçersiz giriş hatası seçeneğin altında gösterilir.
  const open_error = state.error && state.is_public === true ? state.error : null;
  const inline_error = state.error && state.is_public !== true ? state.error : null;

  return (
    <div className={form.form}>
      <div className={form.field}>
        <label htmlFor={checkbox_id} className={form.check}>
          <input
            id={checkbox_id}
            type="checkbox"
            name="is_public"
            checked={is_public}
            aria-disabled={pending}
            aria-describedby={help_id}
            onChange={onChange}
          />
          Profilim herkese açık olsun
        </label>
        <p id={help_id} className={form.help}>
          {is_public
            ? "Profilin ve ürün sayfalarındaki adın ziyaretçilere görünüyor."
            : "Kapalıyken profil sayfan açılmaz, ürün sayfalarında adın yerine “Ekip üyesi · rol” yazar."}
        </p>
        <p role="status" className={form.help}>
          {pending
            ? "Kaydediliyor…"
            : state.success
              ? state.is_public
                ? "Profilin artık herkese açık."
                : "Profilin artık yalnızca sana görünür."
              : null}
        </p>
      </div>
      {inline_error ? <ErrorMessage message={inline_error} /> : null}

      <dialog
        ref={dialog}
        className={dialog_styles.dialog}
        aria-labelledby={title_id}
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <div className={dialog_styles.body}>
          <h2 id={title_id}>Profilini herkese aç</h2>
          <Notice tone="info" title={VISIBILITY_NOTICE}>
            Ziyaretçiler profilini aşağıdaki gibi görecek. İstediğin zaman yeniden kapatabilirsin.{" "}
            {SHARE_PREVIEW_NOTE}
          </Notice>
          <ProfilePreview profile={data.preview.profile} products={data.preview.products} />
          {open_error ? <ErrorMessage message={open_error} /> : null}
          <div className={form.actions}>
            <Button variant="primary" aria-disabled={pending} onClick={() => save(true)}>
              {pending ? "Kaydediliyor…" : "Profilimi herkese aç"}
            </Button>
            <Button
              variant="text"
              aria-disabled={pending}
              onClick={() => {
                if (!pending) dialog.current?.close();
              }}
            >
              Vazgeç
            </Button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
