/**
 * Ürün kaydı çalışma anı doğrulama — GEÇİCİ olarak elle yazıldı (features/auth/schemas.ts kalıbı).
 * Doğrulama kütüphanesi henüz seçilmedi (AGENTS.md · Açık konular). Seçildiğinde bu dosya o kütüphaneyle
 * yeniden yazılır; dışarıya açılan fonksiyon imzaları aynı kalırsa çağıranlar etkilenmez.
 *
 * İki seviye (AC-1.1.1-05):
 *  - parseProductDraft     → "Taslak Kaydet": kırpma, üst sınır, sabit liste. Zorunluluk ve alt sınır ARANMAZ.
 *  - checkProductSubmission → gönderim: zorunlu alanlar ve alt sınırlar (taslak doğrulamasından sonra).
 *  - parseProductForSubmission → ikisi birlikte; gönderim akışı (T-014) bunu kullanır (AC-1.1.1-07).
 */
import {
  checkProductSubmission,
  FIELD_LABELS,
  charLength as length,
  type LimitedTextField,
  PRODUCT_TEXT_LIMITS,
  SLUG_FORMAT_ERROR,
  SLUG_LIMITS,
  SLUG_PATTERN,
} from "@/shared/product-rules/fields";
import { normalizeRaw, normalizeText } from "@/shared/text";
import { acceptsVideoAsLink } from "@/shared/units/units";
import type {
  DraftVersion,
  MaturityContext,
  ProductDraft,
  ProductFieldErrors,
  ProductFormOptions,
} from "./types";

/**
 * Alan sınırları, slug kuralları ve gönderim seviyesi kontrolü `shared/product-rules/fields.ts`'e
 * taşındı (T-058; önizleme ve inceleme de kullanır). Buradan da dışa açılır, importlar değişmez.
 */
export {
  checkProductSubmission,
  type LimitedTextField,
  PRODUCT_TEXT_LIMITS,
  SLUG_FORMAT_ERROR,
  SLUG_LIMITS,
  SLUG_PATTERN,
} from "@/shared/product-rules/fields";

export const MAX_TECHNOLOGIES = 5;

export const TECHNOLOGIES_LIMIT_ERROR = `En fazla ${MAX_TECHNOLOGIES} teknoloji etiketi seçilebilir.`;

export const SLUG_TAKEN_ERROR = "Bu sayfa adresi kullanılıyor; başka bir adres seçin.";

/**
 * Destek e-postası üst sınırı (US-1.3.2): 254 karakter (RFC 5321 yol sınırı).
 * RFC 5321, Tech Lead onaylı (5 Ara). Ekranda sayaç gösterilmez.
 */
/** Sprint alanının göründüğü kaynak kodu (`sources.code`; T-001 · divizyon-veri #189). */
export const SPRINT_SOURCE = "sprint_case";

export const SPRINT_INVALID_ERROR = "Seçilen sprint geçerli değil. Listeden bir sprint seçin.";

/** Gönderimde (DB 23514) kaynak "Sprint case" iken sprint boş. */
export const SPRINT_REQUIRED_ERROR =
  "Ürün gönderilemedi: Sprint zorunludur. Kaynak “Sprint case” iken listeden bir sprint seçin.";

/**
 * Sprint kaynaklı 23514 (divizyon-veri #189, 072000). Kod tek başına nedeni ayırmaz (teknoloji
 * sınırı, gönderim koşulları da 23514); DB mesajı "sprint" içerir:
 *  - "sprint bulunamadı ya da henüz başlamadı" → `invalid` (kayıt)
 *  - "Sprint case kaynağında sprint zorunludur" → `required` (gönderim)
 */
export function sprintViolation(
  error: { code?: string; message?: string } | null | undefined,
): "invalid" | "required" | null {
  if (error?.code !== "23514") return null;
  const message = (error.message ?? "").toLocaleLowerCase("tr-TR");
  if (!message.includes("sprint")) return null;
  return message.includes("zorunlu") ? "required" : "invalid";
}

export const SUPPORT_EMAIL_MAX = 254;

/**
 * Destek e-postası biçimi (AC-1.3.2-02): boşluksuz yerel kısım, tek "@", en az bir noktalı alan adı
 * (boş etiket yok). Adresin gerçekten var olduğu denetlenmez.
 */
export const SUPPORT_EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export const SUPPORT_EMAIL_FORMAT_ERROR = "Geçerli bir e-posta adresi girin (ör. ekip@ornek.com).";

/** Olgunluk seviyesi "Yayında" kodu (maturity_levels.code). Ürün durumu `published` ile karıştırılmaz. */
export const LIVE_MATURITY = "live";

/**
 * "Yayında" seviyesini açan bağlantı türleri (AC-1.4.1-02). Bağlantının varlığı yeter; erişilebilirlik
 * sonucu (`check_status`) aranmaz (şema belgesi v1).
 */
export const LIVE_ELIGIBLE_LINK_TYPES = ["live_demo", "app_store", "play_store"] as const;

export const MATURITY_LIVE_LOCKED_ERROR =
  "“Yayında” seviyesi için üründe canlı demo, App Store ya da Google Play bağlantısı olmalı. Bağlantı ekleyin ya da başka bir seviye seçin.";

/** Yeni Medya ve Animasyon'da "Yayında" kilidinin metni: tanıtım videosu da yeter (T-157). */
export const MATURITY_LIVE_LOCKED_VIDEO_ERROR =
  "“Yayında” seviyesi için üründe canlı demo, App Store ya da Google Play bağlantısı ya da tanıtım videosu olmalı. Bağlantı ya da video ekleyin veya başka bir seviye seçin.";

/** "Yayında" kilidinin birime göre metni (T-157). */
export function maturityLiveLockedError(unit: string | null | undefined): string {
  return acceptsVideoAsLink(unit) ? MATURITY_LIVE_LOCKED_VIDEO_ERROR : MATURITY_LIVE_LOCKED_ERROR;
}

/**
 * Olgunluk kuralı (AC-1.4.1-02), saf fonksiyon: "Yayında" yalnızca üründe uygun bağlantı varsa
 * seçilebilir; diğer seviyeler ve boş seçim her zaman geçer. Yeni (kaydedilmemiş) üründe bağlantı
 * olamayacağı için çağıran `hasLiveEligibleLink: false` geçer.
 */
export function isMaturityAllowed(
  maturity: string | null,
  { hasLiveEligibleLink, hasValidVideo = false, unit }: MaturityContext,
): boolean {
  return (
    maturity !== LIVE_MATURITY || hasLiveEligibleLink || (hasValidVideo && acceptsVideoAsLink(unit))
  );
}

export type Validation<T> = { ok: true; data: T } | { ok: false; fieldErrors: ProductFieldErrors };

/** Sunucunun kabul ettiği kodlar; seçenekler veritabanından okunur, koda yazılmaz (AC-1.1.1-02). */
export type AllowedCodes = {
  category: readonly string[];
  platforms: readonly string[];
  source: readonly string[];
  partner_id: readonly string[];
  technologies: readonly string[];
  maturity: readonly string[];
  /** Başlamış sprint kimlikleri; `null` liste okunamadı (yalnız biçim aranır, kural DB'de). */
  sprint_id: readonly number[] | null;
  /**
   * Kategori kodu → birim (`categories.unit`, T-157): platform zorunluluğu ve "Yayında" kuralı
   * seçilen kategorinin birimine göredir. Verilmezse ya da birim yoksa Yazılım sayılır.
   */
  categoryUnits?: Readonly<Record<string, string | null>>;
};

/** Seçilen kategorinin birimi; bilinmiyorsa `null` (Yazılım sayılır · T-157). */
export function unitForCategory(allowed: AllowedCodes, category: string | null): string | null {
  return (category && allowed.categoryUnits?.[category]) || null;
}

export function toAllowedCodes(options: ProductFormOptions): AllowedCodes {
  const values = (list: { value: string }[]) => list.map((o) => o.value);
  return {
    category: values(options.categories),
    platforms: values(options.platforms),
    source: values(options.sources),
    partner_id: values(options.partners),
    technologies: values(options.technologies),
    maturity: values(options.maturity_levels),
    sprint_id: options.sprints ? options.sprints.map((s) => s.id) : null,
    categoryUnits: Object.fromEntries(options.categories.map((c) => [c.value, c.unit ?? null])),
  };
}

/** Metin normalleştirme `shared/text.ts`'e taşındı (revizyon karşılaştırması da kullanır). */
export { normalizeText };

/** Sayaçta ve sınır kontrolünde kullanılan uzunluk: kırpılmış metnin karakter sayısı. */
export function countChars(value: string): number {
  return length(normalizeText(value));
}

/**
 * Yazarken ve yapıştırırken sınır (AC-1.1.1-04): kırpılmış uzunluğu `max`'ı aşan metni sondan keser.
 * Baştaki boşluk sayılmadığı için kesme noktası ondan sonra hesaplanır; kod noktası bölünmez.
 */
export function clampToLimit(value: string, max: number): string {
  const raw = normalizeRaw(value);
  if (countChars(raw) <= max) return raw;
  const chars = [...raw];
  const leading = chars.length - [...raw.trimStart()].length;
  return chars.slice(0, leading + max).join("");
}

function readText(formData: FormData, name: string): string | null {
  const raw = formData.get(name);
  if (typeof raw !== "string") return null;
  const value = normalizeText(raw);
  return value.length ? value : null;
}

/**
 * `maturityContext` zorunludur: "Yayında" kuralı (AC-1.4.1-02) ekran atlansa da sunucuda aranır.
 * Daha önce "Yayında" seçilmiş üründen uygun bağlantı sonradan kalktıysa kayıt sessizce düzeltilmez;
 * olgunluk alanına hata döner.
 */
export function parseProductDraft(
  formData: FormData,
  allowed: AllowedCodes,
  maturityContext: MaturityContext,
): Validation<ProductDraft> {
  const fieldErrors: ProductFieldErrors = {};

  const text = (field: LimitedTextField) => {
    const value = readText(formData, field);
    const { max } = PRODUCT_TEXT_LIMITS[field];
    if (value && length(value) > max) {
      fieldErrors[field] = `${FIELD_LABELS[field]} en fazla ${max} karakter olabilir.`;
    }
    return value;
  };

  const choice = (
    field: Exclude<
      keyof AllowedCodes,
      "technologies" | "platforms" | "sprint_id" | "categoryUnits"
    >,
  ) => {
    const value = readText(formData, field);
    if (value && !allowed[field].includes(value)) {
      fieldErrors[field] =
        `Listeden geçerli bir ${FIELD_LABELS[field].toLocaleLowerCase("tr")} seçin.`;
    }
    return value;
  };

  // Biçim ve üst sınır taslakta da aranır: geçersiz adres hiç kaydedilmez. Alt sınır gönderimde.
  const slug = () => {
    const value = readText(formData, "slug");
    if (value && length(value) > SLUG_LIMITS.max) {
      fieldErrors.slug = `${FIELD_LABELS.slug} en fazla ${SLUG_LIMITS.max} karakter olabilir.`;
    } else if (value && !SLUG_PATTERN.test(value)) {
      fieldErrors.slug = SLUG_FORMAT_ERROR;
    }
    return value;
  };

  // Sabit liste ve ardından "Yayında" kuralı; geçersiz kod için yalnızca liste hatası gösterilir.
  // Birim formda seçilen kategoriden gelir (T-157): video yalnız Yeni Medya ve Animasyon'da yeter.
  const maturity = (unit: string | null) => {
    const value = choice("maturity");
    if (!fieldErrors.maturity && !isMaturityAllowed(value, { ...maturityContext, unit })) {
      fieldErrors.maturity = maturityLiveLockedError(unit);
    }
    return value;
  };

  // Biçim ve üst sınır taslakta da aranır (AC-1.3.2-02). Boş bırakmak adresi siler (null).
  const supportEmail = () => {
    const value = readText(formData, "support_email");
    if (value && length(value) > SUPPORT_EMAIL_MAX) {
      fieldErrors.support_email = `${FIELD_LABELS.support_email} en fazla ${SUPPORT_EMAIL_MAX} karakter olabilir.`;
    } else if (value && !SUPPORT_EMAIL_PATTERN.test(value)) {
      fieldErrors.support_email = SUPPORT_EMAIL_FORMAT_ERROR;
    }
    return value;
  };

  // T-001: kaynak "Sprint case" değilse sprint null (DB de aynı kuralı uygular). Değer pozitif tam
  // sayı ve başlamış sprint listesinde olmalı; liste okunamadıysa yalnız biçim aranır.
  const sprint = (source: string | null): number | null => {
    if (source !== SPRINT_SOURCE) return null;
    const value = readText(formData, "sprint_id");
    if (!value) return null;
    const id = /^[1-9][0-9]{0,15}$/.test(value) ? Number(value) : NaN;
    if (!Number.isSafeInteger(id) || (allowed.sprint_id && !allowed.sprint_id.includes(id))) {
      fieldErrors.sprint_id = SPRINT_INVALID_ERROR;
      return null;
    }
    return id;
  };

  // T-001 · AC-1.1.1-01/02: Platform çoklu seçim; taslakta 0 seçim serbest, gönderimde en az 1 zorunlu.
  const platforms = [
    ...new Set(
      formData
        .getAll("platforms")
        .filter((v): v is string => typeof v === "string")
        .map(normalizeText)
        .filter(Boolean),
    ),
  ];
  if (platforms.some((code) => !allowed.platforms.includes(code))) {
    fieldErrors.platforms = "Listeden geçerli platformlar seçin.";
  }

  const technologies = [
    ...new Set(
      formData
        .getAll("technologies")
        .filter((v): v is string => typeof v === "string")
        .map(normalizeText)
        .filter(Boolean),
    ),
  ];
  if (technologies.some((code) => !allowed.technologies.includes(code))) {
    fieldErrors.technologies = "Listeden geçerli teknoloji etiketleri seçin.";
  } else if (technologies.length > MAX_TECHNOLOGIES) {
    fieldErrors.technologies = TECHNOLOGIES_LIMIT_ERROR;
  }

  const source = choice("source");
  const name = text("name");
  const summary = text("summary");
  const description = text("description");
  const category = choice("category");
  const data: ProductDraft = {
    name,
    summary,
    description,
    category,
    platforms,
    source,
    sprint_id: sprint(source),
    slug: slug(),
    partner_id: choice("partner_id"),
    technologies,
    maturity: maturity(unitForCategory(allowed, category)),
    support_email: supportEmail(),
  };

  return Object.keys(fieldErrors).length ? { ok: false, fieldErrors } : { ok: true, data };
}

/**
 * Gönderim seviyesi doğrulama (AC-1.1.1-07): taslak kuralları (üst sınır, sabit liste, slug biçimi)
 * ve ardından zorunlu alan ve alt sınırlar. Ekran atlansa da geçersiz kayıt gönderilemez.
 * Saf fonksiyon; gönderim butonu ve akışı T-014'tedir.
 */
export function parseProductForSubmission(
  formData: FormData,
  allowed: AllowedCodes,
  maturityContext: MaturityContext,
): Validation<ProductDraft> {
  const draft = parseProductDraft(formData, allowed, maturityContext);
  if (!draft.ok) return draft;
  const fieldErrors = checkProductSubmission(
    draft.data,
    unitForCategory(allowed, draft.data.category),
  );
  return Object.keys(fieldErrors).length ? { ok: false, fieldErrors } : draft;
}

/**
 * Formdaki gizli alanların adları. `product_id` form ilk açılışta sunucuda üretilir (create_draft_product
 * `p_id`); `updated_at` ilk kayıttan sonra fonksiyonun döndürdüğü sürümdür.
 */
export const DRAFT_VERSION_FIELDS = { id: "product_id", updatedAt: "updated_at" } as const;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Gizli alanlardan taslak kimliği ve sürümü. id her zaman geçerli bir uuid olmalı. Sürüm boşsa
 * henüz kaydedilmemiş yeni ürün (`current: null`, id create_draft_product'a `p_id` olarak gider),
 * geçerli bir zamansa mevcut taslak. Diğer her durum geçersizdir (ekranı atlayan istek); sayfa
 * yenilenmelidir.
 */
export function parseDraftVersion(
  formData: FormData,
): { ok: true; id: string; current: DraftVersion | null } | { ok: false } {
  const read = (name: string) => {
    const raw = formData.get(name);
    return typeof raw === "string" ? raw.trim() : "";
  };
  const id = read(DRAFT_VERSION_FIELDS.id);
  const updatedAt = read(DRAFT_VERSION_FIELDS.updatedAt);

  if (!UUID_PATTERN.test(id)) return { ok: false };
  if (!updatedAt) return { ok: true, id, current: null };
  if (Number.isNaN(Date.parse(updatedAt))) return { ok: false };
  return { ok: true, id, current: { id, updated_at: updatedAt } };
}
