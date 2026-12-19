import { requiresPlatform } from "@/shared/units/units";

/**
 * Ürün alanlarının saf kuralları: alan tipleri, sınırlar, slug biçimi ve gönderim seviyesi kontrolü
 * (T-058). Ürün ekibi (kayıt, gönderim) ve Program Ekibi (önizleme, inceleme) aynı kuralları
 * kullanır. `features/product-submission/schemas.ts` ve `types.ts` buradan yeniden dışa açar;
 * feature içindeki importlar değişmez.
 */

/**
 * Taslak seviyesinde doğrulanmış ürün alanları. Boş alan `null`, teknoloji yoksa boş dizi.
 * Sprint (`sprint_id`, T-001): yalnız kaynak 'sprint_case' iken dolu; divizyon-veri #189 (072000).
 */
export type ProductDraft = {
  name: string | null;
  summary: string | null;
  description: string | null;
  category: string | null;
  /** Seçilen platform kodları (`platforms.code`, T-001 · AC-1.1.1-01/02); gönderimde en az 1 zorunlu. */
  platforms: string[];
  source: string | null;
  slug: string | null;
  partner_id: string | null;
  /** Başlamış sprint (`ortak.sprints.id`); kaynak 'sprint_case' değilse null. */
  sprint_id: number | null;
  technologies: string[];
  /** Olgunluk seviyesi kodu (maturity_levels.code); ürün durumundan ayrı bir küme. */
  maturity: string | null;
  /** Destek e-postası (US-1.3.2); herkese açık görünür. */
  support_email: string | null;
};

export type ProductDraftField = keyof ProductDraft;

export type ProductFieldErrors = Partial<Record<ProductDraftField, string>>;

/** Alan sınırları (ADR v8 §4.4, AC-1.1.1-01). Sayıma boşluk ve noktalama dahildir. */
export const PRODUCT_TEXT_LIMITS = {
  name: { min: 3, max: 60 },
  summary: { min: 20, max: 120 },
  description: { min: 300, max: 3000 },
} as const;

export type LimitedTextField = keyof typeof PRODUCT_TEXT_LIMITS;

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

export const FIELD_LABELS: Record<ProductDraftField, string> = {
  name: "Ad",
  summary: "Özet",
  description: "Açıklama",
  category: "Kategori",
  platforms: "Platform",
  source: "Kaynak",
  slug: "Sayfa adresi",
  partner_id: "Partner",
  sprint_id: "Sprint",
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
  "platforms",
  "source",
  "slug",
] as const satisfies readonly ProductDraftField[];

export const SLUG_FORMAT_ERROR =
  "Sayfa adresi yalnızca küçük harf (a–z), rakam ve kelimeler arasında tek tire (-) içerebilir.";

/** Karakter sayısı: kod noktası (Postgres `char_length` ile aynı); emoji ikiye bölünmez. */
export function charLength(value: string): number {
  return [...value].length;
}

/**
 * Gönderim seviyesi: zorunlu alan, alt sınır ve slug uzunluğu. Taslak doğrulamasından geçmiş veriye
 * uygulanır. `unit` seçili kategorinin birimidir (T-157): platform yalnız Yazılım'da zorunludur;
 * birim verilmezse Yazılım sayılır.
 */
export function checkProductSubmission(
  draft: ProductDraft,
  unit?: string | null,
): ProductFieldErrors {
  const fieldErrors: ProductFieldErrors = {};

  for (const field of REQUIRED_FOR_SUBMISSION) {
    if (field === "platforms" && !requiresPlatform(unit)) continue;
    const value = draft[field];
    if (Array.isArray(value) ? value.length === 0 : !value) {
      fieldErrors[field] =
        field === "platforms" ? "En az bir platform seçin." : `${FIELD_LABELS[field]} zorunludur.`;
    }
  }

  for (const field of Object.keys(PRODUCT_TEXT_LIMITS) as LimitedTextField[]) {
    const value = draft[field];
    const { min } = PRODUCT_TEXT_LIMITS[field];
    if (value && charLength(value) < min) {
      fieldErrors[field] = `${FIELD_LABELS[field]} en az ${min} karakter olmalı.`;
    }
  }

  // Gönderimde slug iki uçtan da sınırlanır; taslak doğrulaması atlanmış veriye karşı üst sınır yeniden aranır.
  if (draft.slug) {
    const slugLength = charLength(draft.slug);
    if (slugLength < SLUG_LIMITS.min) {
      fieldErrors.slug = `${FIELD_LABELS.slug} en az ${SLUG_LIMITS.min} karakter olmalı.`;
    } else if (slugLength > SLUG_LIMITS.max) {
      fieldErrors.slug = `${FIELD_LABELS.slug} en fazla ${SLUG_LIMITS.max} karakter olabilir.`;
    }
  }

  return fieldErrors;
}
