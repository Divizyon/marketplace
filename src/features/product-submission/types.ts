import type { SprintOption } from "@/shared/sprints/types";
import type { FormState } from "@/shared/result";
import type { ProductDraft } from "@/shared/product-rules/fields";
import type { ProductStatus } from "@/shared/product-status";
import type { OpenRevisionStatus } from "./revision-types";

/** Ürünlerim satırı (AC-1.1.3-01). Gerekçe metni taşınmaz; yalnızca "geri çevrildi" bilgisi. */
export type MyProduct = {
  id: string;
  name: string;
  /** Okunur kategori adı (sözlük etiketi); sözlükte yoksa kod. */
  category: string;
  /** Kapak küçük görselinin imzalı URL'si; kapak yoksa ya da imzalanamadıysa null. */
  cover_url: string | null;
  status: ProductStatus;
  updated_at: string;
  /** Taslak + rejection_reason dolu (AC-1.1.3-02). */
  isRejected: boolean;
  /** Yayında + bekleyen revizyon var (AC-1.1.3-03). */
  hasPendingRevision: boolean;
};

export type MyProductsPage = {
  items: MyProduct[];
  total: number;
};

/** Seçim listelerinin tek biçimi: `value` kayda yazılan kod (ya da partner id), `label` Türkçe metin. */
export type SelectOption = { value: string; label: string };

/**
 * Olgunluk seviyesi seçeneği (US-1.4.1 · AC-1.4.1-01): `marketplace.maturity_levels`'tan.
 * Açıklama veritabanında boş olabilir; boşsa ekranda gösterilmez.
 */
export type MaturityOption = SelectOption & { description: string | null };

/**
 * Kategori seçeneği (T-145): birimi ve aktifliğiyle. Formda yalnız aktifler birim başlıklarıyla
 * listelenir; üründe kayıtlı pasif kategori değerini korur.
 */
export type CategoryOption = SelectOption & { unit?: string | null; isActive?: boolean };

/** Kayıt formundaki seçenekler; marketplace sözlük tablolarından gelir (AC-1.1.1-02). */
export type ProductFormOptions = {
  /**
   * Başlamış sprintler (`shared/sprints` · listStartedSprints; T-001). `null`: liste okunamadı;
   * form açılır, Sprint alanı hata metni gösterir ve kayıtlı değer korunur.
   */
  sprints: SprintOption[] | null;
  categories: CategoryOption[];
  platforms: SelectOption[];
  sources: SelectOption[];
  partners: SelectOption[];
  technologies: SelectOption[];
  maturity_levels: MaturityOption[];
};

/**
 * Ürün alanı tipleri `shared/product-rules/fields.ts`'e taşındı (T-058; gönderim kuralı da orada).
 * Buradan da dışa açılır, importlar değişmez.
 */
export type {
  ProductDraft,
  ProductDraftField,
  ProductFieldErrors,
} from "@/shared/product-rules/fields";

/**
 * Formdaki salt okunur "Dönem" alanı (T-092 · US-6.3.1). Ürün ekibi dönemi seçemez ve değiştiremez:
 * oluşturulma tarihine denk gelen dönem kayıtta atanır, sonra yalnızca Program Ekibi değiştirir.
 * - `new`: henüz kaydedilmemiş ürün; `current` bugünü içeren dönemin adı, yoksa `null`.
 * - `assigned`: ürünün dönemi.
 * - `unassigned`: dönem yok (denk gelen dönem yoktu); ürün eksik bilgi listesindedir.
 * - `error`: dönem okunamadı; form yine açılır.
 */
export type ProductPeriodView =
  | { kind: "new"; current: string | null }
  | { kind: "assigned"; name: string }
  | { kind: "unassigned" }
  | { kind: "error" };

/**
 * Olgunluk seviyesi kuralı için ürün bilgisi: "Yayında" yalnızca uygun bağlantı varsa (AC-1.4.1-02).
 * Yeni Medya ve Animasyon'da geçerli tanıtım videosu da yeter (T-157); `unit` verilmezse Yazılım.
 */
export type MaturityContext = {
  hasLiveEligibleLink: boolean;
  /** Kayıtlı geçerli (YouTube, Loom, Vimeo) tanıtım videosu var mı. */
  hasValidVideo?: boolean;
  /** Seçili kategorinin birimi (`categories.unit`). */
  unit?: string | null;
};

/**
 * Kaydedilmiş taslağın kimliği ve sürümü. İlk kayıttan sonra formda gizli alanlarda tutulur:
 * sonraki "Taslak Kaydet" aynı ürünü günceller (mükerrer kayıt olmaz), `updated_at` koşullu
 * güncellemenin sürümüdür (AGENTS.md · Mimari ve güvenlik).
 */
export type DraftVersion = { id: string; updated_at: string };

/** "Taslak Kaydet" action durumu. `shared/result.ts`'teki FormState'i yerelde genişletir. */
export type SaveDraftState = FormState & {
  product?: DraftVersion;
  kind?: "session_expired";
  server_draft?: { version: DraftVersion; values: ProductDraft };
};

/**
 * Ret kararı: kim ve ne zaman (T-021 · AC-2.3.2-03). `activity_log`'un en son `rejected` ya da
 * `revision_rejected` kaydından okunur; ürün ve revizyon tablolarında karar veren kolonu yoktur.
 * TODO(AC-2.3.2-03, Tech Lead kararı): Tech Lead'in ürün ekibine son ret kaydının
 * gerekçe/zaman/görünen adını döndüren dar veri sözleşmesi gelince `readLatestRejection` ona
 * geçecek; ad `rejectionActorLabel`'dan (status-bar.ts) eklenecek. `ortak.users` erişimi genişletilmez.
 */
export type RejectionDecision = {
  /** Karar veren Program Ekibi üyesi (`ortak.users.id`). Şimdilik ekranda gösterilmez. */
  actor_id: string;
  /** Karar zamanı (UTC). */
  at: string;
};

/** Gösterilecek ret: gerekçe (düz metin), işaretli alanlar ve karar. Kayıt yoksa `decision` null. */
export type RejectionInfo = {
  reason: string;
  fields: string[] | null;
  decision: RejectionDecision | null;
};

/**
 * Durum çubuğunun verisi (T-022 · US-2.4.1, T-023 · US-2.4.2). Gerekçeler düz metindir.
 * Her alan yalnızca ilgili durumda dolar; gerisi `null`.
 */
export type StatusBarData = {
  status: ProductStatus;
  /** En son durum geçişi kaydının zamanı (UTC); kayıt yoksa `null`. */
  last_action_at: string | null;
  /** Taslak + gerekçe (geri çevrilmiş taslak). */
  rejection: RejectionInfo | null;
  /** Yayından kaldırıldı: gerekçe ve en son `unpublished` kaydının zamanı. */
  unpublish: { reason: string | null; at: string | null } | null;
  /** Yayında: açık revizyonun durumu ve gösterilecek ret; gösterilecek bir şey yoksa `null`. */
  revision: {
    open_status: OpenRevisionStatus | null;
    last_rejection: RejectionInfo | null;
  } | null;
  /** Arşivlendi + Taslak olarak korunan revizyon var: arşivleme zamanı; yoksa `null` (AC-2.5.1-04). */
  archive_notice: { at: string | null } | null;
};
