/**
 * Koleksiyon (T-125 · US-8.1.1). Kaynak: `divizyon-veri` `docs/marketplace/koleksiyon.md` (#256).
 *
 * Koleksiyon ürünlerin kalıcı bir vitrin gruplamasıdır; seçkiden (E4) ayrıdır, sunum ve sunucu notu
 * içermez (AC-8.1.1-05). Adlar veritabanındakiyle aynıdır. Kapak (`cover_path`) ve renk teması
 * (`color_theme`) henüz formda yok: kapak için Storage kuralı, renk için sabit liste bekleniyor.
 */
import type { Maturity } from "@/shared/product-status";

export const COLLECTION_KINDS = ["theme", "sprint", "period", "smart"] as const;
export type CollectionKind = (typeof COLLECTION_KINDS)[number];

export const COLLECTION_KIND_LABELS: Record<CollectionKind, string> = {
  theme: "Tema",
  sprint: "Sprint",
  period: "Dönem",
  smart: "Akıllı",
};

export const COLLECTION_KIND_HELP: Record<CollectionKind, string> = {
  theme: "Yayındaki ürünleri kendin seçer ve sıralarsın.",
  sprint: "Seçtiğin sprintin yayındaki ürünleri kendiliğinden eklenir.",
  period: "Seçtiğin dönemin yayındaki ürünleri kendiliğinden eklenir.",
  smart: "Ürünler belirlediğin kurala göre eklenir.",
};

export const COLLECTION_STATUS_LABELS = {
  draft: "Taslak",
  published: "Yayında",
  closed: "Kapalı",
} as const;
export type CollectionStatus = keyof typeof COLLECTION_STATUS_LABELS;

export function is_collection_kind(value: string): value is CollectionKind {
  return (COLLECTION_KINDS as readonly string[]).includes(value);
}

export function is_collection_status(value: string): value is CollectionStatus {
  return Object.hasOwn(COLLECTION_STATUS_LABELS, value);
}

/**
 * Alan sınırları (AC-8.1.1-01, AC-8.1.3-01, -02). Başlık ve açıklamayı veritabanı denetlemez; sunucu
 * doğrulaması tek engeldir. Hikâye ve küratör notunun üst sınırı veritabanında da vardır.
 */
export const COLLECTION_LIMITS = {
  title_min: 3,
  title_max: 80,
  description_max: 200,
  story_max: 1500,
  curator_note_max: 160,
} as const;

/** Ürün arama listesinde bir seferde gösterilen en fazla ürün ve arama metni sınırı. */
export const COLLECTION_CANDIDATE_LIMIT = 20;
export const COLLECTION_SEARCH_MAX = 100;

export type CollectionFormValues = {
  title: string;
  description: string;
  /** Hikâye, Markdown (T-127). */
  story_markdown: string;
  /** Seçilmediyse boş; oluşturduktan sonra değişmez. */
  kind: string;
  /** `ortak.sprints` kimliği; yalnız `sprint` türünde. */
  sprint_id: string;
  /** `marketplace.periods` kimliği; yalnız `period` türünde. */
  period_id: string;
};
export type CollectionField = keyof CollectionFormValues;
export type CollectionFieldErrors = Partial<Record<CollectionField, string>>;

/** Formdaki sprint ya da dönem seçeneği. */
export type SourceOption = { value: string; label: string };

/** Doğrulanmış alanlar, veritabanına yazılacak biçimde. */
export type CollectionInput = {
  title: string;
  description: string | null;
  story_markdown: string | null;
  kind: CollectionKind;
  sprint_id: number | null;
  period_id: string | null;
};

export type CollectionFormState = {
  success?: boolean;
  error?: string;
  /** Başka biri araya kayıt yaptı ya da koleksiyon artık yok. */
  stale?: boolean;
  fieldErrors?: CollectionFieldErrors;
  values?: CollectionFormValues;
  updated_at?: string;
};
export const INITIAL_COLLECTION_FORM_STATE: CollectionFormState = {};

/** Yönetim listesinin satırı. Filtre ve sayılar T-128'de. */
export type CollectionListItem = {
  id: string;
  title: string;
  kind: CollectionKind;
  status: CollectionStatus;
  updated_at: string;
};

export type CollectionDetail = CollectionListItem & {
  slug: string;
  description: string | null;
  story_markdown: string | null;
  sprint_id: number | null;
  period_id: string | null;
};

/** Koleksiyondaki ya da eklenebilir ürün. Yalnızca vitrinde görünen ürünler döner. */
export type CollectionProduct = {
  id: string;
  name: string;
  team_name: string | null;
  maturity: Maturity | null;
  cover_url: string | null;
  /** Arşivlenen ürün "Arşiv" rozetiyle kalır (AC-8.1.1-03). */
  archived: boolean;
  /** Yalnız bu koleksiyondaki not (AC-8.1.3-03); eklenebilir ürün listesinde `null`. */
  curator_note: string | null;
};

export type CollectionContents = {
  /** Koleksiyon sırasıyla. */
  items: CollectionProduct[];
  /** Elle eklenmiş ama vitrinden kalktığı için görünmeyen ürün sayısı (yalnız Tema). */
  hidden_count: number;
};

/** Ürün işlemlerinin sonucu; hatada da okunabildiyse güncel içerik döner. */
export type CollectionProductResult =
  | { ok: true; contents: CollectionContents }
  | { ok: false; error: string; contents?: CollectionContents };

export const COLLECTION_NO_ACCESS = "Bu işlem için Program Ekibi yetkisi gerekiyor.";
export const COLLECTION_INVALID_FORM = "Form bilgisi geçersiz. Sayfayı yenileyip tekrar dene.";
export const COLLECTION_SAVE_FAILED = "Koleksiyon kaydedilemedi. Tekrar dene.";
export const COLLECTION_LOAD_FAILED = "Koleksiyon bilgileri şu an okunamadı. Sayfayı yenile.";
export const COLLECTION_NETWORK_ERROR =
  "Bağlantı yok. Girdiklerin duruyor; bağlantı gelince tekrar dene.";
export const COLLECTION_STALE_ERROR = "Koleksiyon bu sırada değişti.";
export const COLLECTION_STALE_HELP =
  "Değişikliklerin kaydedilmedi. Güncel hali yüklersen girdiklerin silinir; gerekiyorsa önce kopyala.";
export const COLLECTION_SAVED = "Koleksiyon kaydedildi.";
export const COLLECTION_PRODUCT_FAILED = "Ürün listesi güncellenemedi. Tekrar dene.";
export const COLLECTION_PRODUCTS_CHANGED =
  "Ürün listesi bu sırada değişti. Güncel listeyi kontrol edip tekrar dene.";
export const COLLECTION_PRODUCT_NOT_PUBLISHED =
  "Bu ürün artık yayında değil. Yalnız yayındaki ürünü ekleyebilirsin.";
export const CURATOR_NOTE_LABEL = "Küratörün notu";
export const CURATOR_NOTE_FAILED = "Not kaydedilemedi. Tekrar dene.";
export const CURATOR_NOTE_CHANGED = "Not bu sırada değişti, seninki kaydedilmedi.";
export const CURATOR_NOTE_NOT_MEMBER = "Bu ürün artık koleksiyonda değil. Not kaydedilmedi.";
export const COLLECTION_NOT_THEME =
  "Bu koleksiyonun ürünleri kendiliğinden belirlenir; elle değiştirilemez.";
