"use client";

import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useActionState, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button, buttonClass } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Notice } from "@/shared/ui/Notice";
import { TextField } from "@/shared/ui/TextField";
import form from "@/shared/ui/form.module.css";
import { checkSameSelectionTitle, createSelection } from "../actions";
import { is_network_error } from "../network";
import { validateSelection } from "../schemas";
import {
  INITIAL_CREATE_SELECTION_STATE,
  SELECTION_DUPLICATE_TITLE,
  SELECTION_LIMITS,
  SELECTION_NETWORK_ERROR,
  SELECTION_SAVE_FAILED,
  type CreateSelectionState,
  type SelectionField,
  type SelectionFieldErrors,
  type SelectionFormValues,
} from "../types";
import { isPastEventDate, PAST_EVENT_DATE_WARNING } from "../warnings";
import { SelectionCountedField } from "./SelectionCountedField";
import styles from "./SelectionCreateForm.module.css";

const EMPTY_VALUES: SelectionFormValues = { title: "", description: "", event_date: "" };
const FIELD_ORDER: readonly SelectionField[] = ["title", "description", "event_date"];

/** Yazmaya ara verildikten sonra aynı başlık kontrolünün çalıştığı süre (ms). */
export const TITLE_CHECK_DELAY_MS = 500;

function fieldErrorsOf(values: SelectionFormValues): SelectionFieldErrors {
  const result = validateSelection(values);
  return result.ok ? {} : result.fieldErrors;
}

/**
 * Oluşturma action'ını istemcide güvenle çağırır (TS-F4.1-008 · AC-4.1.1-05), karar ve revizyon
 * kaydındaki yöntemle: çevrimdışıysa istek gönderilmez; ağ hatası ya da beklenmeyen hata formun
 * üstünde mesaj olarak döner, hata sayfası açılmaz ve alanlar (bileşen durumunda) korunur.
 * Sunucunun `redirect`'i istemcide bu promise'i reddeder; `unstable_rethrow` onu Next'e bırakır.
 */
async function createSelectionSafely(
  prev: CreateSelectionState,
  formData: FormData,
): Promise<CreateSelectionState> {
  if (!navigator.onLine) return { error: SELECTION_NETWORK_ERROR };
  try {
    return await createSelection(prev, formData);
  } catch (error) {
    unstable_rethrow(error);
    return { error: is_network_error(error) ? SELECTION_NETWORK_ERROR : SELECTION_SAVE_FAILED };
  }
}

/**
 * Yeni etkinlik seçkisi formu (T-064 · AC-4.1.1-02…05).
 * - Alanlar kontrollüdür: sunucu hatası dönse de girilenler kaybolmaz (AC-4.1.1-05).
 * - İlk gönderim denemesinden sonra hatalar yazdıkça güncellenir; hatalı alanlar vurgulanır ve ilk
 *   hatalı alana odaklanılır (AC-4.1.1-04). Tarayıcı doğrulaması yerine aynı kural kullanılır (noValidate).
 * - Geçmiş tarih yalnızca uyarıdır, gönderimi engellemez (AC-4.1.1-03). Aynı başlık engellenir (T-170 ·
 *   AC-4.1.1-03, PO kararı 21 Ara): her tuşta değil, yazmaya ara verince ya da başlık alanından çıkınca
 *   sunucuda kontrol edilir ve "Bu başlıkta bir seçki zaten var" alanın altında gösterilir; başlık değişince
 *   hata kalkar. Kontrol bitmeden gönderilirse aynı hatayı sunucu döner (createSelection).
 * - Gönderim sürerken düğme kilitlenir; seçki id'si sayfada bir kez üretilir, tekrar basış aynı id'yi
 *   gönderir (çift kayıt engeli · AC-4.1.1-05). Bağlantı yokken form ekranda kalır (createSelectionSafely).
 */
export function SelectionCreateForm({ selectionId }: { selectionId: string }) {
  const [state, formAction, pending] = useActionState(
    createSelectionSafely,
    INITIAL_CREATE_SELECTION_STATE,
  );
  const [values, setValues] = useState<SelectionFormValues>(EMPTY_VALUES);
  const [attempted, setAttempted] = useState(false);
  // Sunucunun alan hataları yalnızca son gönderimden sonra alan değişmediyse gösterilir.
  const [editedSinceSubmit, setEditedSinceSubmit] = useState(false);
  // Son kontrol edilen başlık ve sonucu; uyarı yalnızca başlık o hâlindeyken gösterilir.
  const [titleCheck, setTitleCheck] = useState<{ title: string; same: boolean } | null>(null);

  const clientErrors = attempted ? fieldErrorsOf(values) : {};
  const serverErrors = editedSinceSubmit ? {} : (state.fieldErrors ?? {});
  const sameTitle = titleCheck?.same === true && titleCheck.title === values.title;
  const errors: SelectionFieldErrors = {
    ...(sameTitle ? { title: SELECTION_DUPLICATE_TITLE } : {}),
    ...serverErrors,
    ...clientErrors,
  };
  const pastDate = isPastEventDate(values.event_date);

  // Aynı başlık için ikinci kez sorulmaz; kontrol hata verirse sonraki denemede yeniden sorulur.
  const requestedTitle = useRef<string | null>(null);
  const checkTitle = useCallback(async (title: string) => {
    if (title.trim().length < SELECTION_LIMITS.title_min || requestedTitle.current === title)
      return;
    requestedTitle.current = title;
    try {
      setTitleCheck({ title, same: await checkSameSelectionTitle(title) });
    } catch {
      requestedTitle.current = null;
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void checkTitle(values.title), TITLE_CHECK_DELAY_MS);
    return () => clearTimeout(timer);
  }, [values.title, checkTitle]);

  function update(field: SelectionField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setEditedSinceSubmit(true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    setAttempted(true);
    setEditedSinceSubmit(false);
    const found: SelectionFieldErrors = {
      ...(sameTitle ? { title: SELECTION_DUPLICATE_TITLE } : {}),
      ...fieldErrorsOf(values),
    };
    const first = FIELD_ORDER.find((field) => found[field]);
    if (first) {
      event.preventDefault();
      event.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    }
  }

  return (
    <form action={formAction} onSubmit={handleSubmit} noValidate className={form.form}>
      {state.error ? <ErrorMessage message={state.error} /> : null}
      <input type="hidden" name="id" value={selectionId} readOnly />
      <div className={styles.title_group} onBlur={() => void checkTitle(values.title)}>
        <SelectionCountedField
          label="Başlık"
          name="title"
          value={values.title}
          onValueChange={(value) => update("title", value)}
          min={SELECTION_LIMITS.title_min}
          max={SELECTION_LIMITS.title_max}
          required
          error={errors.title}
        />
      </div>
      <SelectionCountedField
        label="Kısa açıklama"
        name="description"
        value={values.description}
        onValueChange={(value) => update("description", value)}
        max={SELECTION_LIMITS.description_max}
        multiline
        error={errors.description}
      />
      <div className={styles.date_group}>
        <TextField
          label="Etkinlik tarihi"
          name="event_date"
          type="date"
          value={values.event_date}
          onChange={(event) => update("event_date", event.target.value)}
          required
          error={errors.event_date}
        />
        {pastDate ? <Notice tone="info" role="status" title={PAST_EVENT_DATE_WARNING} /> : null}
      </div>
      <div className={styles.actions}>
        <Button type="submit" disabled={pending}>
          {pending ? "Oluşturuluyor…" : "Seçki oluştur"}
        </Button>
        <Link href="/review" className={buttonClass({ variant: "text" })}>
          Vazgeç
        </Link>
      </div>
    </form>
  );
}
