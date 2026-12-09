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

/** Vitrin detayında gösterilen bağlantı. */
export type ShowcaseLink = {
  linkType: string;
  title: string;
  url: string;
};

/** Vitrin filtreleri (US-3.4.1). Teknoloji ve Sprint yok: filters.ts başındaki not. */
export type FilterKey = "category" | "maturity" | "platform" | "source";

/** Sıralama seçenekleri (AC-3.4.1-01): En Yeni, Son Güncellenen, Ada Göre (A–Z). */
export type SortKey = "newest" | "updated" | "name";

export type FilterOption = { value: string; label: string };

/** Filtre seçenekleri; marketplace sözlük tablolarından, sözlükteki sırayla gelir. */
export type FilterOptions = Record<FilterKey, FilterOption[]>;

/**
 * Adresten okunmuş, sözlükle doğrulanmış filtre ve sıralama durumu. `q`: sadeleştirilmiş arama
 * metni (US-3.4.2); boş metin arama yok demektir. `page`: 1'den başlayan sayfa numarası.
 */
export type ShowcaseQuery = Record<FilterKey, string[]> & {
  q: string;
  sort: SortKey;
  page: number;
};

/**
 * Vitrin listesinin bir sayfası. Toplam sayı yoktur (`list_public_products` döndürmez); yalnızca
 * sonraki sayfanın olup olmadığı bilinir.
 */
export type ShowcasePage = {
  products: ShowcaseProduct[];
  hasNextPage: boolean;
};
