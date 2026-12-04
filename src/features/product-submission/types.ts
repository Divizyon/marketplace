import type { FormState } from "@/shared/result";

/** Seçim listelerinin tek biçimi: `value` kayda yazılan kod (ya da partner id), `label` Türkçe metin. */
export type SelectOption = { value: string; label: string };

/** Kayıt formundaki seçenekler; marketplace sözlük tablolarından gelir (AC-1.1.1-02). */
export type ProductFormOptions = {
  categories: SelectOption[];
  platforms: SelectOption[];
  sources: SelectOption[];
  partners: SelectOption[];
  technologies: SelectOption[];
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
};

export type ProductDraftField = keyof ProductDraft;

export type ProductFieldErrors = Partial<Record<ProductDraftField, string>>;

/**
 * Kaydedilmiş taslağın kimliği ve sürümü. İlk kayıttan sonra formda gizli alanlarda tutulur:
 * sonraki "Taslak Kaydet" aynı ürünü günceller (mükerrer kayıt olmaz), `updated_at` koşullu
 * güncellemenin sürümüdür (AGENTS.md · Mimari ve güvenlik).
 */
export type DraftVersion = { id: string; updated_at: string };

/** "Taslak Kaydet" action durumu. `shared/result.ts`'teki FormState'i yerelde genişletir. */
export type SaveDraftState = FormState & { product?: DraftVersion };
