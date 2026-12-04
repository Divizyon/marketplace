/**
 * Ürün kaydı çalışma anı doğrulama — GEÇİCİ olarak elle yazıldı (features/auth/schemas.ts kalıbı).
 * Doğrulama kütüphanesi henüz seçilmedi (AGENTS.md · Açık konular). Seçildiğinde bu dosya o kütüphaneyle
 * yeniden yazılır; dışarıya açılan fonksiyon imzaları aynı kalırsa çağıranlar etkilenmez.
 *
 * İki seviye (AC-1.1.1-05):
 *  - parseProductDraft     → "Taslak Kaydet": kırpma, üst sınır, sabit liste. Zorunluluk ve alt sınır ARANMAZ.
 *  - checkProductSubmission → gönderim: zorunlu alanlar ve alt sınırlar (taslak doğrulamasından sonra).
 */
import type {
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

/**
 * GEÇİCİ üst sınır: slug biçimi ve uzunluğu ADR v8 §4.4'ten alınacak. O zamana kadar sunucunun
 * sınırsız metin kabul etmemesi için konuldu (AGENTS.md · Mimari ve güvenlik).
 */
export const SLUG_MAX_LENGTH = 100;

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

export type Validation<T> = { ok: true; data: T } | { ok: false; fieldErrors: ProductFieldErrors };

/** Sunucunun kabul ettiği kodlar; seçenekler veritabanından okunur, koda yazılmaz (AC-1.1.1-02). */
export type AllowedCodes = {
  category: readonly string[];
  platform: readonly string[];
  source: readonly string[];
  partner_id: readonly string[];
  technologies: readonly string[];
};

export function toAllowedCodes(options: ProductFormOptions): AllowedCodes {
  const values = (list: { value: string }[]) => list.map((o) => o.value);
  return {
    category: values(options.categories),
    platform: values(options.platforms),
    source: values(options.sources),
    partner_id: values(options.partners),
    technologies: values(options.technologies),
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

export function parseProductDraft(
  formData: FormData,
  allowed: AllowedCodes,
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

  // TODO(ADR v8 §4.4): slug biçimi ve uzunluk sınırı ADR'dan alınacak; benzersizlik T-002 (AC-1.1.1-06).
  const slug = () => {
    const value = readText(formData, "slug");
    if (value && length(value) > SLUG_MAX_LENGTH) {
      fieldErrors.slug = `${FIELD_LABELS.slug} en fazla ${SLUG_MAX_LENGTH} karakter olabilir.`;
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
    fieldErrors.technologies = `En fazla ${MAX_TECHNOLOGIES} teknoloji etiketi seçilebilir.`;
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
  };

  return Object.keys(fieldErrors).length ? { ok: false, fieldErrors } : { ok: true, data };
}

/** Gönderim seviyesi: zorunlu alan ve alt sınır. Taslak doğrulamasından geçmiş veriye uygulanır. */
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

  return fieldErrors;
}
