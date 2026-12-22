/**
 * Etkinlik seçkisi oluşturma (T-064 · AC-4.1.1). Alan sınırları divizyon-veri #220'deki
 * `marketplace.selections` kısıtlarıyla ve `assert_selection_fields` ile aynıdır.
 * Seçki durumları (draft, published, closed, archived) veri katmanında tanımlıdır (`selections_status_check`);
 * burada yalnızca ekran etiketleri tutulur (T-066). Üretilen tipte `status` metindir; `isSelectionStatus` ile doğrulanır.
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

/** Ürün ekleme listesinde bir seferde gösterilen ürün sayısı (`list_selection_candidates` varsayılanı). */
export const SELECTION_CANDIDATE_LIMIT = 20;

/**
 * Liste sınıra ulaşınca gösterilen uyarı (T-065 · AC-4.1.2-01). Sayfalama yok (Tech Lead, #133
 * incelemesi); sınırın dışındaki ürünlere adıyla aranarak ulaşılır.
 */
export const CANDIDATE_LIMIT_NOTICE = `İlk ${SELECTION_CANDIDATE_LIMIT} ürün gösteriliyor; aradığın ürün yoksa adıyla ara.`;

/** Beklenmeyen veritabanı hatası; ayrıntı sunucu loguna yazılır. */
export const SELECTION_SAVE_FAILED = "İşlem şu an yapılamadı. Bilgilerin korunuyor; tekrar dene.";

/** Bağlantı yokken ya da istek ağda düşünce (TS-F4.1-008 · AC-4.1.1-05); form ekranda kalır. */
export const SELECTION_NETWORK_ERROR =
  "Seçki kaydedilemedi. Bağlantını kontrol edip tekrar dene; bilgilerin korunuyor.";

export const SELECTION_NO_ACCESS =
  "Bu işlem için yetkin yok. Oturumun kapanmış olabilir; yeniden giriş yapıp tekrar dene.";

export const SELECTION_LOAD_FAILED =
  "Seçki bilgileri şu an yüklenemedi. Sayfayı yenileyip tekrar dene.";

/**
 * Veritabanı hata ipuçlarının (`22023`, `23514`, `23505` hint'leri) kullanıcı metinleri
 * (divizyon-veri · docs/marketplace/secki.md · Hata sözleşmesi).
 */
export const SELECTION_HINT_MESSAGES = {
  title_length: `Başlık ${SELECTION_LIMITS.title_min}–${SELECTION_LIMITS.title_max} karakter olmalı.`,
  description_length: `Kısa açıklama en fazla ${SELECTION_LIMITS.description_max} karakter olabilir.`,
  event_date_required: "Etkinlik tarihini seç.",
  note_length: `Not en fazla ${SELECTION_LIMITS.note_max} karakter olabilir.`,
  order_mismatch: "Ürün listesi güncel değil. Güncel hali yükleyip sırayı tekrar düzenle.",
  invalid_status: "Seçilen durum filtresi geçersiz. Filtreleri temizleyip tekrar dene.",
  invalid_paging: "Sayfa bilgisi geçersiz. Listeyi ilk sayfadan aç.",
  query_length: "Arama metni en fazla 100 karakter olabilir.",
  product_not_published: "Bu ürün artık yayında değil; seçkiye eklenemez.",
  no_products: "Ürünsüz seçki yayımlanamaz. Önce seçkiye ürün ekle.",
  duplicate_product: "Bu ürün seçkide zaten var.",
  // T-170 · AC-4.1.1-03 (PO kararı 21 Ara): etkin bir seçki aynı başlığı taşıyor (`23505`).
  duplicate_title: "Bu başlıkta bir seçki zaten var",
} as const;

/** Aynı başlık hatası (AC-4.1.1-03): oluşturma, düzenleme, kopya ve geri getirme penceresinde alanın altında. */
export const SELECTION_DUPLICATE_TITLE = SELECTION_HINT_MESSAGES.duplicate_title;

export type SelectionHint = keyof typeof SELECTION_HINT_MESSAGES;

/** Ürün işlemlerinin (ekleme, çıkarma, sıralama, not) sonucu. `stale`: seçki başka biri tarafından değişti. */
export type SelectionProductActionResult =
  { ok: true; updated_at: string } | { ok: false; error: string; stale?: boolean };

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
  /** Kare ikon (T-156): onaylı logo; yoksa ikon `cover_url`'ün ortasından kırpılır. */
  icon_url?: string | null;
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

/** Veritabanından metin olarak dönen durum kodunu doğrular (üretilen tipte `status: string`). */
export function isSelectionStatus(value: string): value is SelectionStatus {
  return Object.hasOwn(SELECTION_STATUS_LABELS, value);
}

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
 * Yayımlama, kapatma ve paylaşım (T-068 · AC-4.1.5). Durum yalnızca sunucuda, `publish_selection` ve
 * `close_selection` ile değişir (ADR v8 §4.2); işlem geçmişini bu fonksiyonlar yazar (AC-4.1.5-05).
 */

/** Yayımlama ve kapatma sonucu: ürün işlemleriyle aynı biçim (`stale`: seçki başka biri tarafından değişti). */
export type SelectionStatusActionResult = SelectionProductActionResult;

export const SELECTION_PUBLISHED = "Seçki yayımlandı. Kısa bağlantı ve QR kodu artık çalışıyor.";

export const SELECTION_CLOSED =
  "Seçki kapatıldı. Kısa bağlantı ve QR kodları artık açılmıyor; istersen yeniden yayımlayabilirsin.";

/*
 * Arşivleme ve geri getirme (T-069 · AC-4.1.6). Durum yalnızca sunucuda, `archive_selection` ve
 * `unarchive_selection` ile değişir; önceki durum ve işlem geçmişi veritabanında tutulur.
 */

/** Yayında seçki arşivlenmez (AC-4.1.6-01): ekranda açıklama, sunucuda aynı metinle ret. */
export const SELECTION_ARCHIVE_REQUIRES_CLOSE = "Arşivlemek için önce seçkiyi kapatın.";

export const SELECTION_ARCHIVE_KEEPS = "Seçki silinmez, istediğin zaman geri getirebilirsin.";

export const SELECTION_ARCHIVED =
  "Seçki arşive kaldırıldı. Varsayılan listede görünmez; istediğin zaman geri getirebilirsin.";

export const SELECTION_UNARCHIVED = "Seçki arşivden geri getirildi; önceki durumuyla açıldı.";

/**
 * Arşivden geri getirmede başlık çakışması (T-170 · PO kararı 21 Ara): etkin bir seçki aynı başlığı
 * taşıyor; pencere açılır, önerilen ad (`suggested_title`) alana dolu gelir.
 */
export const SELECTION_UNARCHIVE_TITLE_CONFLICT =
  "Bu başlıkta etkin bir seçki var, yeni bir ad ver.";

/**
 * Geri getirme sonucu: durum eylemleriyle aynı biçim, ek olarak başlık çakışması (`title_conflict`).
 * `field_error`: pencerede yazılan ad da geçersiz ya da çakışıyor; ad alanının altında gösterilir.
 */
export type UnarchiveSelectionResult =
  | { ok: true; updated_at: string }
  | {
      ok: false;
      error: string;
      stale?: boolean;
      title_conflict?: { suggested_title: string; field_error?: string };
    };

/** Ürünsüz seçkide "Yayınla" pasiftir; sunucudan `no_products` gelirse de aynı metin gösterilir. */
export const SELECTION_NO_PRODUCTS = SELECTION_HINT_MESSAGES.no_products;

export const SELECTION_QR_UNAVAILABLE =
  "QR kodu yalnızca Yayında seçki için indirilebilir. Sayfayı yenileyip tekrar dene.";

export const SELECTION_SHARE_LOAD_FAILED =
  "Paylaşım bağlantısı şu an yüklenemedi. Sayfayı yenileyip tekrar dene.";

/**
 * Yayında seçkinin paylaşım bilgisi (AC-4.1.5-02). `url` ve `display` işaretsizdir (elle yazılan
 * bağlantı); `qr_svg` `?via=qr` taşıyan adresin QR'ıdır (erişim sayacı kanalı).
 */
export type SelectionShareLink = {
  code: string;
  url: string;
  display: string;
  qr_svg: string;
};

/** PNG QR indirme sonucu: PNG sunucuda üretilir, base64 olarak döner. */
export type SelectionQrPngResult =
  { ok: true; code: string; png_base64: string } | { ok: false; error: string };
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

/*
 * Kopyalama (T-070 · AC-4.1.7). Kopya `copy_selection` ile Taslak olarak açılır; yalnız Yayında ürünler
 * sıraları ve notlarıyla gelir. İstatistik ve bağlantı kopyalanmaz, kopyaya yeni kısa kod üretilir.
 */

/** Kopyalama formunun değerleri: başlık ve etkinlik tarihi (açıklama kaynaktan veritabanında gelir). */
export type CopySelectionValues = Pick<SelectionFormValues, "title" | "event_date">;

/** `copySelection` server action'ının `useActionState` durumu; hata dönüşünde girilenler korunur. */
export type CopySelectionState = {
  values?: CopySelectionValues;
  fieldErrors?: Partial<Record<keyof CopySelectionValues, string>>;
  error?: string;
};

export const INITIAL_COPY_SELECTION_STATE: CopySelectionState = {};

/** Kaynak seçki yok ya da silinmiş: `copy_selection` satır döndürmedi. */
export const SELECTION_NOT_FOUND = "Seçki bulunamadı. Sayfayı yenileyip tekrar dene.";

const COPY_SUFFIX = " (Kopya)";
const COPY_SUFFIX_PATTERN = /\s*\(Kopya(\s+\d+)?\)$/;

/**
 * Kopyanın varsayılan başlığı (AC-4.1.7-01): "<başlık> (Kopya)". 100 karakteri aşarsa "(Kopya)"
 * korunur, başlık sondan kısaltılır; böylece varsayılan başlık her zaman kaydedilebilir.
 * Kaynak zaten bir kopyaysa ("X (Kopya)", "X (Kopya 2)") ek atılır, kökten "X (Kopya)" önerilir
 * (T-170 · PO kararı 21 Ara). Bu ad değiştirilmeden gönderilirse veritabanı etkin seçkilerde boş olan
 * ilk adı verir: "X (Kopya)", "X (Kopya 2)", "X (Kopya 3)"… (`COPY_TITLE_AUTO_FIELD`).
 */
export function copyTitle(title: string): string {
  const trimmed = title.trim();
  const root = trimmed.replace(COPY_SUFFIX_PATTERN, "").trim();
  const base = [...([...root].length >= SELECTION_LIMITS.title_min ? root : trimmed)];
  const room = SELECTION_LIMITS.title_max - [...COPY_SUFFIX].length;
  return `${base.slice(0, room).join("").trimEnd()}${COPY_SUFFIX}`;
}

/** Yönlendirme adresinde atlanan ürün sayısı (`?skipped=N`); detay ekranı bildirimi buradan okur. */
export const COPY_SKIPPED_PARAM = "skipped";

/**
 * Kopya penceresindeki gizli alan: başlık varsayılan öneriyle aynıysa "1". O zaman başlık veritabanına boş
 * gider ve `copy_selection` benzersiz "(Kopya N)" adını kendisi seçer (T-170; yarışta da güvenli).
 */
export const COPY_TITLE_AUTO_FIELD = "title_auto";

/** Kopya penceresinde öneri değiştirilmediyken başlık alanının altındaki açıklama (T-170). */
export const COPY_TITLE_AUTO_HELP =
  "Bu adda etkin bir seçki varsa kopyaya sıradaki numara verilir: (Kopya 2), (Kopya 3)…";
