import type { ProductDetailLink } from "@/shared/product-detail/ProductDetail";
import type { LinkType } from "@/shared/product-rules/links";
import type { Maturity } from "@/shared/product-status";

/** Vitrin kartında gösterilen alanlar. Yalnızca herkese açık alanlar (ADR v8 §2). */
export type ShowcaseProduct = {
  id: string;
  slug: string;
  name: string;
  summary: string;
  category: string;
  maturity: Maturity | null;
};

/**
 * Vitrin detayında gösterilen bağlantı (AC-3.2.1-01): ortak detay bileşeninin bağlantı biçimi.
 * `label` butonda görünen tür etiketidir (`link_types` sözlüğü), `title` ekibin girdiği başlıktır.
 */
export type ShowcaseLink = ProductDetailLink & { link_type: LinkType; label: string };

/** Vitrin filtreleri (US-3.4.1). Teknoloji ve Sprint yok: filters.ts başındaki not. */
export type FilterKey = "category" | "maturity" | "platform" | "source";

/** Sıralama seçenekleri (AC-3.4.1-01): En Yeni, Son Güncellenen, Ada Göre (A–Z). */
export type SortKey = "newest" | "updated" | "name";

export type FilterOption = { value: string; label: string };

/** Filtre seçenekleri; marketplace sözlük tablolarından, sözlükteki sırayla gelir. */
export type FilterOptions = Record<FilterKey, FilterOption[]>;

/** Adresten okunmuş, sözlükle doğrulanmış filtre ve sıralama durumu. */
export type ShowcaseQuery = Record<FilterKey, string[]> & { sort: SortKey };
