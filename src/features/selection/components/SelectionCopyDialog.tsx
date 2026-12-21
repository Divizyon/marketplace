"use client";

import { useActionState, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Notice } from "@/shared/ui/Notice";
import { TextField } from "@/shared/ui/TextField";
import form from "@/shared/ui/form.module.css";
import dialogStyles from "@/shared/ui/dialog.module.css";
import { copySelection } from "../actions";
import { validateSelection } from "../schemas";
import {
  COPY_TITLE_AUTO_FIELD,
  COPY_TITLE_AUTO_HELP,
  copyTitle,
  INITIAL_COPY_SELECTION_STATE,
  SELECTION_LIMITS,
  type CopySelectionState,
  type CopySelectionValues,
} from "../types";
import { isPastEventDate, PAST_EVENT_DATE_WARNING, skippedProductsText } from "../warnings";
import { SelectionCountedField } from "./SelectionCountedField";
import styles from "./SelectionCopyDialog.module.css";

type Props = {
  sourceId: string;
  sourceTitle: string;
  /** Kopyanın id'si: sayfa isteğinde bir kez üretilir, `copy_selection`'a `p_id` olarak gider. */
  copyId: string;
  /** Kaynakta yayında olmayan ürün sayısı: bunlar kopyaya alınmaz (AC-4.1.7-02). */
  unpublishedCount: number;
};

type Field = keyof CopySelectionValues;
type FieldErrors = NonNullable<CopySelectionState["fieldErrors"]>;
const FIELD_ORDER: readonly Field[] = ["title", "event_date"];

function fieldErrorsOf(values: CopySelectionValues): FieldErrors {
  const result = validateSelection({ ...values, description: "" });
  if (result.ok) return {};
  const { title, event_date } = result.fieldErrors;
  return { ...(title ? { title } : {}), ...(event_date ? { event_date } : {}) };
}

/**
 * "Seçkiyi kopyala" butonu ve penceresi (T-070 · AC-4.1.7-01…03). Her durumdaki seçkide (Arşiv
 * dahil) görünür.
 * - Başlık varsayılan "<başlık> (Kopya)", 3–100 sayaçlı; etkinlik tarihi zorunlu ve boş başlar.
 *   Geçmiş tarih yalnız uyarıdır (T-064 · AC-4.1.1-03). Alan kuralları oluşturma formuyla aynıdır.
 * - Başlık tekildir (T-170 · AC-4.1.1-03): öneri değiştirilmezse veritabanı benzersiz "(Kopya N)" adını
 *   seçer; elle yazılan başlık etkin bir seçkiyle çakışırsa alanın altında hata gösterilir.
 * - Kaynakta yayında olmayan ürün varsa kaç tanesinin alınmayacağı önceden yazılır (AC-4.1.7-02).
 * - Gönderim sürerken buton kilitlenir, ikinci gönderim durdurulur; her gönderim aynı `copyId`'yi
 *   taşır, veritabanı aynı id ile ikinci kopya açmaz (çift kayıt engeli).
 * Kopya sunucuda Taslak olarak oluşur; başarıda kopyanın detayına yönlendirilir.
 */
export function SelectionCopyDialog({ sourceId, sourceTitle, copyId, unpublishedCount }: Props) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <div className={styles.copy}>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Seçkiyi kopyala
      </Button>
      <dialog
        ref={dialog}
        className={dialogStyles.dialog}
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          setOpen(false);
        }}
      >
        {open ? (
          <div className={dialogStyles.body}>
            <h2 id={titleId}>Seçkiyi kopyala</h2>
            <CopyForm
              sourceId={sourceId}
              sourceTitle={sourceTitle}
              copyId={copyId}
              unpublishedCount={unpublishedCount}
              onCancel={() => setOpen(false)}
            />
          </div>
        ) : null}
      </dialog>
    </div>
  );
}

function CopyForm({
  sourceId,
  sourceTitle,
  copyId,
  unpublishedCount,
  onCancel,
}: Props & { onCancel: () => void }) {
  const [state, formAction, pending] = useActionState(copySelection, INITIAL_COPY_SELECTION_STATE);
  const [suggestedTitle] = useState(() => copyTitle(sourceTitle));
  const [values, setValues] = useState<CopySelectionValues>(() => ({
    title: suggestedTitle,
    event_date: "",
  }));
  // Öneri değiştirilmediyse benzersiz "(Kopya N)" adını veritabanı seçer (T-170).
  const titleAuto = values.title === suggestedTitle;
  // Pencere açıkken id sabit kalır: sayfa sunucudan yeniden çizilse de tekrar gönderim aynı id'yi taşır.
  const [id] = useState(copyId);
  const [attempted, setAttempted] = useState(false);
  const [editedSinceSubmit, setEditedSinceSubmit] = useState(false);
  // Gönderim sürerken ikinci gönderimi durdurur; `pending` ilk tıklamadan hemen sonra güncellenmeyebilir.
  const submitting = useRef(false);

  useEffect(() => {
    // Sunucudan sonuç döndü (hata): yeni gönderime izin verilir. Başarıda yönlendirilir.
    submitting.current = false;
  }, [state]);

  const clientErrors = attempted ? fieldErrorsOf(values) : {};
  const serverErrors = editedSinceSubmit ? {} : (state.fieldErrors ?? {});
  const errors: FieldErrors = { ...serverErrors, ...clientErrors };
  const pastDate = isPastEventDate(values.event_date);

  function update(field: Field, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setEditedSinceSubmit(true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (submitting.current || pending) {
      event.preventDefault();
      return;
    }
    setAttempted(true);
    setEditedSinceSubmit(false);
    const found = fieldErrorsOf(values);
    const first = FIELD_ORDER.find((field) => found[field]);
    if (first) {
      event.preventDefault();
      event.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    submitting.current = true;
  }

  return (
    <form action={formAction} onSubmit={handleSubmit} noValidate className={form.form}>
      <p className={styles.lead}>
        Kopya Taslak olarak açılır. Yalnızca yayındaki ürünler sıraları ve notlarıyla gelir;
        istatistikler ve bağlantı kopyalanmaz, kopya yayımlanınca yeni bağlantı ve QR kodu alır.
      </p>
      {unpublishedCount > 0 ? (
        <Notice tone="info" role="status" title={skippedProductsText(unpublishedCount, false)} />
      ) : null}
      {state.error ? <ErrorMessage message={state.error} /> : null}
      <input type="hidden" name="id" value={id} readOnly />
      <input type="hidden" name="source_id" value={sourceId} readOnly />
      <input type="hidden" name={COPY_TITLE_AUTO_FIELD} value={titleAuto ? "1" : "0"} readOnly />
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
      {titleAuto ? <p className={form.help}>{COPY_TITLE_AUTO_HELP}</p> : null}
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
      <div className={form.actions}>
        <Button type="submit" disabled={pending}>
          {pending ? "Kopyalanıyor…" : "Kopyala"}
        </Button>
        <Button variant="text" onClick={onCancel}>
          Vazgeç
        </Button>
      </div>
    </form>
  );
}
