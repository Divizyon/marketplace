/**
 * Etkinlik seçkisi oluşturma (T-064 · AC-4.1.1). Alan sınırları divizyon-veri #220'deki
 * `marketplace.selections` kısıtlarıyla ve `assert_selection_fields` ile aynıdır.
 * Seçki durumları (draft, published, closed, archived) veri katmanında tanımlıdır; burada tekrar edilmez.
 */
export const SELECTION_LIMITS = {
  title_min: 3,
  title_max: 100,
  description_max: 300,
} as const;

/** Formda girilen ham değerler; hata dönüşünde form bunlarla doldurulur (AC-4.1.1-05). */
export type SelectionFormValues = {
  title: string;
  description: string;
  event_date: string;
};

export type SelectionField = keyof SelectionFormValues;

export type SelectionFieldErrors = Partial<Record<SelectionField, string>>;

/** Doğrulanmış, kaydedilecek biçim: kırpılmış metin, boş açıklama `null`, tarih `YYYY-MM-DD`. */
export type SelectionInput = {
  title: string;
  description: string | null;
  event_date: string;
};

/** `createSelection` server action'ının `useActionState` durumu. */
export type CreateSelectionState = {
  values?: SelectionFormValues;
  fieldErrors?: SelectionFieldErrors;
  error?: string;
};

export const INITIAL_CREATE_SELECTION_STATE: CreateSelectionState = {};

export const INVALID_FORM_ERROR = "Form bilgisi eksik. Sayfayı yenileyip tekrar dene.";

/** Veri katmanı (divizyon-veri #220) dev'e uygulanıp tipler üretilene kadar dönen hata. */
export const SELECTION_STORAGE_PENDING =
  "Seçki kaydı henüz veritabanına bağlı değil. Bilgilerin korunuyor.";
