import type { FormState } from "@/shared/result";
import type { ProductStatus } from "@/shared/product-status";
import type { OpenRevisionStatus } from "./revision-types";

/** Ürünlerim satırı (AC-1.1.3-01). Gerekçe metni taşınmaz; yalnızca "geri çevrildi" bilgisi. */
export type MyProduct = {
  id: string;
  name: string;
  category: string;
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

/** Kayıt formundaki seçenekler; marketplace sözlük tablolarından gelir (AC-1.1.1-02). */
export type ProductFormOptions = {
  categories: SelectOption[];
  platforms: SelectOption[];
  sources: SelectOption[];
  partners: SelectOption[];
  technologies: SelectOption[];
  maturity_levels: MaturityOption[];
};

/**
 * Taslak seviyesinde doğrulanmış ürün alanları. Boş alan `null`, teknoloji yoksa boş dizi.
 * Sprint alanı ortak şemayı bekliyor (AGENTS.md · Açık konular); netleşene kadar burada yok.
 */
export type ProductDraft = {
  name: string | null;
  summary: string | null;
  description: string | null;
  category: string | null;
  platform: string | null;
  source: string | null;
  slug: string | null;
  partner_id: string | null;
  technologies: string[];
  /** Olgunluk seviyesi kodu (maturity_levels.code); ürün durumundan ayrı bir küme. */
  maturity: string | null;
  /** Destek e-postası (US-1.3.2); herkese açık görünür. */
  support_email: string | null;
};

/** Olgunluk seviyesi kuralı için ürün bilgisi: "Yayında" yalnızca uygun bağlantı varsa (AC-1.4.1-02). */
export type MaturityContext = { hasLiveEligibleLink: boolean };

export type ProductDraftField = keyof ProductDraft;

export type ProductFieldErrors = Partial<Record<ProductDraftField, string>>;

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
 * Durum çubuğunun verisi (T-022 · US-2.4.1, T-023 · US-2.4.2). Gerekçeler düz metindir.
 * Her alan yalnızca ilgili durumda dolar; gerisi `null`.
 */
export type StatusBarData = {
  status: ProductStatus;
  /** En son durum geçişi kaydının zamanı (UTC); kayıt yoksa `null`. */
  last_action_at: string | null;
  /** Taslak + gerekçe (geri çevrilmiş taslak). */
  rejection: { reason: string; fields: string[] | null } | null;
  /** Yayından kaldırıldı: gerekçe ve en son `unpublished` kaydının zamanı. */
  unpublish: { reason: string | null; at: string | null } | null;
  /** Yayında: açık revizyonun durumu ve gösterilecek ret; gösterilecek bir şey yoksa `null`. */
  revision: {
    open_status: OpenRevisionStatus | null;
    last_rejection: { reason: string; fields: string[] | null } | null;
  } | null;
};
