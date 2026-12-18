"use client";

import { useActionState, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Notice } from "@/shared/ui/Notice";
import { TextField } from "@/shared/ui/TextField";
import form from "@/shared/ui/form.module.css";
import { updateSelection } from "../actions";
import { validateSelection } from "../schemas";
import {
  INITIAL_UPDATE_SELECTION_STATE,
  SELECTION_LIMITS,
  SELECTION_SAVED,
  SELECTION_STALE_HELP,
  type SelectionField,
  type SelectionFieldErrors,
  type SelectionFormValues,
} from "../types";
import { useUnsavedChangesGuard } from "../useUnsavedChangesGuard";
import { isPastEventDate, PAST_EVENT_DATE_WARNING } from "../warnings";
import { SelectionCountedField } from "./SelectionCountedField";
import styles from "./SelectionEditForm.module.css";

const FIELD_ORDER: readonly SelectionField[] = ["title", "description", "event_date"];

function fieldErrorsOf(values: SelectionFormValues): SelectionFieldErrors {
  const result = validateSelection(values);
  return result.ok ? {} : result.fieldErrors;
}

function sameValues(a: SelectionFormValues, b: SelectionFormValues): boolean {
  return FIELD_ORDER.every((field) => a[field] === b[field]);
}

type Props = {
  selectionId: string;
  /** Seçkinin bilinen son sürümü (`selections.updated_at`), olduğu gibi; SelectionDetail tutar. */
  updatedAt: string;
  /** Başarılı kayıttan dönen yeni sürüm SelectionDetail'e yazılır. */
  onVersionChange: (updatedAt: string) => void;
  initialValues: SelectionFormValues;
};

/**
 * Seçki başlığı, açıklaması ve tarihi (T-066 · AC-4.1.3-02, -05).
 * - Doğrulama oluşturma formuyla aynıdır (schemas.ts · validateSelection); sunucu ayrıca doğrular.
 * - Kayıtlı değerlerden farklı bir değer varsa sayfadan ayrılırken uyarı çıkar; "Vazgeç" değerleri
 *   son kayıtlı hâline döndürür.
 * - Formda seçkinin bilinen son sürümü gider (ürün işlemleri de ilerletir); başarılı kayıttan sonra
 *   dönen yeni sürüm SelectionDetail'e yazılır.
 *   Başka biri araya kayıt yaptıysa sunucu üstüne yazmaz; girilenler korunur ve güncel hali yükleme
 *   düğmesi gösterilir.
 */
export function SelectionEditForm({
  selectionId,
  updatedAt,
  onVersionChange,
  initialValues,
}: Props) {
  const [state, formAction, pending] = useActionState(
    updateSelection,
    INITIAL_UPDATE_SELECTION_STATE,
  );
  const [values, setValues] = useState<SelectionFormValues>(initialValues);
  const [saved, setSaved] = useState<SelectionFormValues>(initialValues);
  const [attempted, setAttempted] = useState(false);
  const [editedSinceSubmit, setEditedSinceSubmit] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [seenState, setSeenState] = useState(state);

  // Yeni action sonucu: başarıda kayıtlı değerler güncellenir (render sırasında, bir kez).
  if (seenState !== state) {
    setSeenState(state);
    if (state.success && state.values) setSaved(state.values);
  }

  // Yeni sürüm üst bileşene bildirilir (başka bileşenin durumu render sırasında değiştirilmez).
  useEffect(() => {
    if (state.success && state.updated_at) onVersionChange(state.updated_at);
  }, [state, onVersionChange]);

  const dirty = !sameValues(values, saved);
  useUnsavedChangesGuard(dirty && !reloading);

  // Koruma kalktıktan sonra sayfa yeniden yüklenir; uyarı penceresi çıkmaz.
  useEffect(() => {
    if (reloading) window.location.reload();
  }, [reloading]);

  const clientErrors = attempted ? fieldErrorsOf(values) : {};
  const serverErrors = editedSinceSubmit ? {} : (state.fieldErrors ?? {});
  const errors: SelectionFieldErrors = { ...serverErrors, ...clientErrors };
  const pastDate = isPastEventDate(values.event_date);
  const showSaved = state.success && !dirty && !pending;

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

  function reset() {
    setValues(saved);
    setAttempted(false);
    setEditedSinceSubmit(true);
  }

  return (
    <form
      action={formAction}
      onSubmit={handleSubmit}
      noValidate
      className={form.form}
      aria-label="Seçki bilgileri"
    >
      {state.stale ? (
        <Notice tone="error" title={state.error}>
          <div className={styles.stale}>
            <p>{SELECTION_STALE_HELP}</p>
            <Button variant="secondary" onClick={() => setReloading(true)}>
              Güncel hali yükle
            </Button>
          </div>
        </Notice>
      ) : state.error ? (
        <ErrorMessage message={state.error} />
      ) : null}
      {showSaved ? <Notice tone="success" role="status" title={SELECTION_SAVED} /> : null}
      <input type="hidden" name="id" value={selectionId} readOnly />
      <input type="hidden" name="updated_at" value={updatedAt} readOnly />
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
        <Button type="submit" disabled={pending || !dirty}>
          {pending ? "Kaydediliyor…" : "Kaydet"}
        </Button>
        <Button variant="text" disabled={pending || !dirty} onClick={reset}>
          Vazgeç
        </Button>
      </div>
    </form>
  );
}
