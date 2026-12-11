/**
 * Etkinlik seçkisi oluşturma (T-064 · AC-4.1.1). Alan sınırları divizyon-veri #220'deki
 * `marketplace.selections` kısıtlarıyla ve `assert_selection_fields` ile aynıdır.
 * Seçki durumları (draft, published, closed, archived) veri katmanında tanımlıdır; burada tekrar edilmez.
 */
import type { Maturity } from "@/shared/product-status";

export const SELECTION_LIMITS = {
  title_min: 3,
  title_max: 100,
  description_max: 300,
  /** Seçkideki ürün notu (AC-4.1.2-05 · `selection_products_note_length`). */
  note_max: 500,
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

/**
 * Ürün ekleme listesindeki yayındaki ürün (T-065 · AC-4.1.2-01). Yalnızca herkese açık alanlar
 * (ADR v8 §2); liste sunucuda yalnız Yayında ürünlerden ve PostgreSQL aramasıyla üretilir.
 * `cover_url` kısa ömürlü imzalı URL'dir; kapak yoksa `null` (yer tutucu çizilir).
 */
export type SelectionCandidate = {
  id: string;
  name: string;
  team_name: string | null;
  maturity: Maturity | null;
  cover_url: string | null;
};

/**
 * Seçkideki ürün: `marketplace.selection_products` satırının (`product_id`, `position`, `note`)
 * ekrandaki karşılığı ve gösterilen ürün bilgisi. `position` 1'den başlar, boşluksuzdur; sunucu
 * görünümü (T-071) aynı alanları okur. Not ziyaretçiye dönmez (AC-4.1.2-05).
 */
export type SelectionProductItem = {
  product: SelectionCandidate;
  position: number;
  note: string | null;
};
