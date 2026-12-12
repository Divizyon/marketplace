"use client";

import Link from "next/link";
import { useActionState, useState, type FormEvent } from "react";
import { Button, buttonClass } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Notice } from "@/shared/ui/Notice";
import { TextField } from "@/shared/ui/TextField";
import form from "@/shared/ui/form.module.css";
import { checkSameSelectionTitle, createSelection } from "../actions";
import { validateSelection } from "../schemas";
import {
  INITIAL_CREATE_SELECTION_STATE,
  SELECTION_LIMITS,
  type SelectionField,
  type SelectionFieldErrors,
  type SelectionFormValues,
} from "../types";
import { isPastEventDate, PAST_EVENT_DATE_WARNING, SAME_TITLE_WARNING } from "../warnings";
import { SelectionCountedField } from "./SelectionCountedField";
import styles from "./SelectionCreateForm.module.css";

const EMPTY_VALUES: SelectionFormValues = { title: "", description: "", event_date: "" };
const FIELD_ORDER: readonly SelectionField[] = ["title", "description", "event_date"];

function fieldErrorsOf(values: SelectionFormValues): SelectionFieldErrors {
  const result = validateSelection(values);
  return result.ok ? {} : result.fieldErrors;
}

/**
 * Yeni etkinlik seçkisi formu (T-064 · AC-4.1.1-02…05).
 * - Alanlar kontrollüdür: sunucu hatası dönse de girilenler kaybolmaz (AC-4.1.1-05).
 * - İlk gönderim denemesinden sonra hatalar yazdıkça güncellenir; hatalı alanlar vurgulanır ve ilk
 *   hatalı alana odaklanılır (AC-4.1.1-04). Tarayıcı doğrulaması yerine aynı kural kullanılır (noValidate).
 * - Geçmiş tarih ve aynı başlık yalnızca uyarıdır, gönderimi engellemez (AC-4.1.1-03). Aynı başlık her
 *   tuşta değil, başlık alanından çıkınca sunucuda kontrol edilir; başlık değişince uyarı kalkar.
 * - Gönderim sürerken düğme kilitlenir; seçki id'si sayfada bir kez üretilir, tekrar basış aynı id'yi
 *   gönderir (çift kayıt engeli · AC-4.1.1-05).
 */
export function SelectionCreateForm({ selectionId }: { selectionId: string }) {
  const [state, formAction, pending] = useActionState(
    createSelection,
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
  const errors: SelectionFieldErrors = { ...serverErrors, ...clientErrors };
  const pastDate = isPastEventDate(values.event_date);
  const sameTitle = titleCheck?.same === true && titleCheck.title === values.title;

  async function checkTitle() {
    const title = values.title;
    if (title.trim().length < SELECTION_LIMITS.title_min || titleCheck?.title === title) return;
    const same = await checkSameSelectionTitle(title).catch(() => false);
    setTitleCheck({ title, same });
  }

  function update(field: SelectionField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setEditedSinceSubmit(true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    setAttempted(true);
    setEditedSinceSubmit(false);
    const found = fieldErrorsOf(values);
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
      <div className={styles.title_group} onBlur={checkTitle}>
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
        {sameTitle ? <Notice tone="info" role="status" title={SAME_TITLE_WARNING} /> : null}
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
