/**
 * Etkinlik seçkisi oluşturma (T-064 · AC-4.1.1). Alan sınırları divizyon-veri #220'deki
 * `marketplace.selections` kısıtlarıyla ve `assert_selection_fields` ile aynıdır.
 * Seçki durumları (draft, published, closed, archived) veri katmanında tanımlıdır (`selections_status_check`);
 * burada yalnızca ekran etiketleri tutulur (T-066). Tipler üretilince `status` tipi onlarla karşılaştırılır.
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
  /**
   * Ürün seçkiye eklendikten sonra vitrinden kalktı (T-066 · AC-4.1.3-06). Satır silinmez; ziyaretçi
   * görünümü (`public_selection_products`) ürünü süzer. Yoksa ürün Yayında sayılır.
   */
  unpublished?: boolean;
};

/** Seçki durumlarının ekran etiketleri (divizyon-veri · docs/marketplace/secki.md). */
export const SELECTION_STATUS_LABELS = {
  draft: "Taslak",
  published: "Yayında",
  closed: "Kapalı",
  archived: "Arşiv",
} as const;

export type SelectionStatus = keyof typeof SELECTION_STATUS_LABELS;

/** İçerik yalnız Taslak, Yayında ve Kapalı seçkide değişir; Arşiv salt okunurdur (AC-4.1.3-03). */
export function isSelectionEditable(status: SelectionStatus): boolean {
  return status !== "archived";
}

/** Seçki detay ve düzenleme ekranının adresi (T-066). T-064 oluşturma sonrası buraya yönlendirir. */
export function selectionPath(id: string): string {
  return `/review/selections/${id}`;
}

/**
 * Seçki detay ekranında gösterilen bilgiler (T-066 · AC-4.1.3-01). `updated_at` veritabanının
 * döndürdüğü metin olarak, olduğu gibi tutulur: mikro saniyeyi kaybetmemek için `Date`'e çevrilmez;
 * kayıtta `p_updated_at` olarak aynen geri gönderilir (AC-4.1.3-05). `event_date` `YYYY-MM-DD`'dir.
 */
export type SelectionDetailData = {
  id: string;
  title: string;
  description: string | null;
  event_date: string;
  status: SelectionStatus;
  updated_at: string;
  /** Son düzenleyenin görünen adı (`updated_by` → `ortak.users`); okunamazsa `null`. */
  updated_by_name: string | null;
};

/**
 * Seçki listesindeki satır (T-067 · AC-4.1.4-01): `list_selections` satırının ekrandaki karşılığı.
 * `product_count` seçkideki tüm ürünler, `unpublished_count` bunlardan vitrinden kalkmış olanlar
 * (T-066 · AC-4.1.3-06 ile aynı "Yayında değil" koşulu). `updated_at` zaman damgası metnidir.
 */
export type SelectionListItem = {
  id: string;
  title: string;
  event_date: string;
  status: SelectionStatus;
  updated_at: string;
  product_count: number;
  unpublished_count: number;
};

/** `updateSelection` server action'ının `useActionState` durumu. */
export type UpdateSelectionState = {
  values?: SelectionFormValues;
  fieldErrors?: SelectionFieldErrors;
  error?: string;
  /** Kayıt başarılı; `values` kaydedilen değerler, `updated_at` yeni sürüm. */
  success?: boolean;
  updated_at?: string;
  /** Ekranın yüklediği sürüm eski: başka biri seçkiyi değiştirmiş, üstüne yazılmadı (AC-4.1.3-05). */
  stale?: boolean;
};

export const INITIAL_UPDATE_SELECTION_STATE: UpdateSelectionState = {};

export const SELECTION_STALE_ERROR = "Seçki sen bu ekranı açtıktan sonra değiştirildi.";

export const SELECTION_STALE_HELP =
  "Değişikliklerin kaydedilmedi. Güncel hali yükleyip tekrar dene.";

export const SELECTION_SAVED = "Değişiklikler kaydedildi.";
/*
 * Sunum (T-071, T-076, T-077). Alan adları divizyon-veri #220 (`marketplace.selections`,
 * `selection_products`, `list_selection_products`) ile aynıdır; sunum durumu ve erişim sayacı
 * henüz şemada yoktur (sentetik, bkz. synthetic.ts).
 */

export type Selection = {
  id: string;
  title: string;
  description: string | null;
  /** YYYY-MM-DD, etkinlik günü (Europe/Istanbul). */
  event_date: string;
  status: SelectionStatus;
  /** 8 karakter, `23456789ABCDEFGHJKMNPQRSTUVWXYZ`. Seçkinin genel bağlantısı bu kodla çözülür. */
  short_code: string;
  updated_at: string;
};

/**
 * Seçkideki ürün: `selection_products` satırı (+ `list_selection_products` alanları); `slug` ve
 * `summary` ziyaretçiye açık `public_products`'tan gelir. `is_public` false ise ürün vitrinde
 * değildir, sunuma girmez.
 */
export type SelectionProduct = {
  product_id: string;
  position: number;
  note: string | null;
  /** Ürünün bu seçkideki kısa kodu (8 karakter, seçki koduyla aynı alfabe). */
  short_code: string;
  name: string;
  slug: string;
  summary: string;
  team_name: string | null;
  cover_path: string | null;
  is_public: boolean;
};

export type PresentationPhase = "not_started" | "opening" | "live" | "closing" | "ended";

/** Sunum durumu kaydı: sunumun doğruluk kaynağı (sahne yazar, izleyiciler okur). */
export type PresentationState = {
  selection_id: string;
  phase: PresentationPhase;
  current_product_id: string | null;
  /** İlk sunuldukları sırayla, tekrarsız. */
  presented_product_ids: string[];
  /** Taslak seçkiyle yapılan prova; izleyiciye yansımaz. */
  is_rehearsal: boolean;
  updated_at: string;
};

/** Erişim kanalı: QR, elle yazılan kısa bağlantı, seçki sayfasındaki "Ürün Sayfasına Git". */
export type AccessChannel = "qr" | "short_link" | "selection_page";

/** `resolve_short_code` dönüşü. `available`: seçki Yayında (bağlantılar yalnızca o zaman açılır). */
export type ShortCodeTarget = {
  kind: "selection" | "product";
  available: boolean;
  selection_id: string;
  /** Yalnızca ürün kodunda. */
  product_slug: string | null;
};
