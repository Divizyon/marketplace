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
import type {
  DraftVersion,
  MaturityContext,
  ProductDraft,
  ProductDraftField,
  ProductFieldErrors,
  ProductFormOptions,
} from "./types";

/** Alan sınırları (ADR v8 §4.4, AC-1.1.1-01). Sayıma boşluk ve noktalama dahildir. */
export const PRODUCT_TEXT_LIMITS = {
  name: { min: 3, max: 60 },
  summary: { min: 20, max: 120 },
  description: { min: 300, max: 3000 },
} as const;

export type LimitedTextField = keyof typeof PRODUCT_TEXT_LIMITS;

export const MAX_TECHNOLOGIES = 5;

export const TECHNOLOGIES_LIMIT_ERROR = `En fazla ${MAX_TECHNOLOGIES} teknoloji etiketi seçilebilir.`;

/**
 * Ürün sayfa adresi (slug) uzunluk sınırı. Taslakta yalnızca `max`, gönderimde `min`–`max` aranır.
 * ADR v8 §4.4 slug için "zorunlu, benzersiz, geçerli adres biçiminde" der; uzunluk 3–60 kalıcıdır
 * (Tech Lead kararı, ADR'a işlenecek).
 */
export const SLUG_LIMITS = { min: 3, max: 60 } as const;

/**
 * Ürün sayfa adresi (slug) biçimi (AC-1.1.1-06), Tech Lead onaylı: küçük harf (a–z), rakam ve
 * kelimeler arasında tek tire; Türkçe karakter yok. Uzunluk SLUG_LIMITS'tedir.
 * Benzersizliği (silinmiş ürünler dahil) veritabanındaki unique kısıt sağlar; ihlal slug alanına döner.
 */
export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const FIELD_LABELS: Record<ProductDraftField, string> = {
  name: "Ad",
  summary: "Özet",
  description: "Açıklama",
  category: "Kategori",
  platform: "Platform",
  source: "Kaynak",
  slug: "Sayfa adresi",
  partner_id: "Partner",
  technologies: "Teknoloji etiketleri",
  maturity: "Olgunluk seviyesi",
  support_email: "Destek e-postası",
};

/** Gönderimde zorunlu alanlar. Sprint ortak şemayı bekliyor; netleşince eklenecek. */
const REQUIRED_FOR_SUBMISSION = [
  "name",
  "summary",
  "description",
  "category",
  "platform",
  "source",
  "slug",
] as const satisfies readonly ProductDraftField[];

export const SLUG_FORMAT_ERROR =
  "Sayfa adresi yalnızca küçük harf (a–z), rakam ve kelimeler arasında tek tire (-) içerebilir.";

export const SLUG_TAKEN_ERROR = "Bu sayfa adresi kullanılıyor; başka bir adres seçin.";

/**
 * Destek e-postası üst sınırı (US-1.3.2): 254 karakter (RFC 5321 yol sınırı).
 * VARSAYIM: ADR v8'de değer yok; Tech Lead'e sorulacak. Ekranda sayaç gösterilmez.
 */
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

/**
 * Olgunluk kuralı (AC-1.4.1-02), saf fonksiyon: "Yayında" yalnızca üründe uygun bağlantı varsa
 * seçilebilir; diğer seviyeler ve boş seçim her zaman geçer. Yeni (kaydedilmemiş) üründe bağlantı
 * olamayacağı için çağıran `hasLiveEligibleLink: false` geçer.
 */
export function isMaturityAllowed(
  maturity: string | null,
  { hasLiveEligibleLink }: MaturityContext,
): boolean {
  return maturity !== LIVE_MATURITY || hasLiveEligibleLink;
}

export type Validation<T> = { ok: true; data: T } | { ok: false; fieldErrors: ProductFieldErrors };

/** Sunucunun kabul ettiği kodlar; seçenekler veritabanından okunur, koda yazılmaz (AC-1.1.1-02). */
export type AllowedCodes = {
  category: readonly string[];
  platform: readonly string[];
  source: readonly string[];
  partner_id: readonly string[];
  technologies: readonly string[];
  maturity: readonly string[];
};

export function toAllowedCodes(options: ProductFormOptions): AllowedCodes {
  const values = (list: { value: string }[]) => list.map((o) => o.value);
  return {
    category: values(options.categories),
    platform: values(options.platforms),
    source: values(options.sources),
    partner_id: values(options.partners),
    technologies: values(options.technologies),
    maturity: values(options.maturity_levels),
  };
}

/**
 * Kırpmasız normalleştirme:
 *  - satır sonları `\n`'e çevrilir (textarea form gönderiminde `\r\n` yollar, tarayıcıdaki sayaç `\n` sayar)
 *  - Unicode NFC'ye çevrilir (macOS'tan yapıştırılan ayrık "ü"/"ş" tek karakter sayılsın)
 */
function normalizeRaw(value: string): string {
  return value.replace(/\r\n?/g, "\n").normalize("NFC");
}

/** Kaydedilen biçim: normalleştirilmiş ve baş/son boşluğu kırpılmış metin (AC-1.1.1-04). */
export function normalizeText(value: string): string {
  return normalizeRaw(value).trim();
}

/** Karakter sayısı: kod noktası (Postgres `char_length` ile aynı); emoji ikiye bölünmez. */
function length(value: string): number {
  return [...value].length;
}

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

  const choice = (field: Exclude<keyof AllowedCodes, "technologies">) => {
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
  const maturity = () => {
    const value = choice("maturity");
    if (!fieldErrors.maturity && !isMaturityAllowed(value, maturityContext)) {
      fieldErrors.maturity = MATURITY_LIVE_LOCKED_ERROR;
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

  const data: ProductDraft = {
    name: text("name"),
    summary: text("summary"),
    description: text("description"),
    category: choice("category"),
    platform: choice("platform"),
    source: choice("source"),
    slug: slug(),
    partner_id: choice("partner_id"),
    technologies,
    maturity: maturity(),
    support_email: supportEmail(),
  };

  return Object.keys(fieldErrors).length ? { ok: false, fieldErrors } : { ok: true, data };
}

/** Gönderim seviyesi: zorunlu alan, alt sınır ve slug uzunluğu. Taslak doğrulamasından geçmiş veriye uygulanır. */
export function checkProductSubmission(draft: ProductDraft): ProductFieldErrors {
  const fieldErrors: ProductFieldErrors = {};

  for (const field of REQUIRED_FOR_SUBMISSION) {
    if (!draft[field]) fieldErrors[field] = `${FIELD_LABELS[field]} zorunludur.`;
  }

  for (const field of Object.keys(PRODUCT_TEXT_LIMITS) as LimitedTextField[]) {
    const value = draft[field];
    const { min } = PRODUCT_TEXT_LIMITS[field];
    if (value && length(value) < min) {
      fieldErrors[field] = `${FIELD_LABELS[field]} en az ${min} karakter olmalı.`;
    }
  }

  // Gönderimde slug iki uçtan da sınırlanır; taslak doğrulaması atlanmış veriye karşı üst sınır yeniden aranır.
  if (draft.slug) {
    const slugLength = length(draft.slug);
    if (slugLength < SLUG_LIMITS.min) {
      fieldErrors.slug = `${FIELD_LABELS.slug} en az ${SLUG_LIMITS.min} karakter olmalı.`;
    } else if (slugLength > SLUG_LIMITS.max) {
      fieldErrors.slug = `${FIELD_LABELS.slug} en fazla ${SLUG_LIMITS.max} karakter olabilir.`;
    }
  }

  return fieldErrors;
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
  const fieldErrors = checkProductSubmission(draft.data);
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
