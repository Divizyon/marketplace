import type { ProductCardPlatform } from "@/shared/product-card/ProductCard";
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
  platforms?: ProductCardPlatform[];
};

/**
 * Vitrin detayında gösterilen bağlantı (AC-3.2.1-01): ortak detay bileşeninin bağlantı biçimi.
 * `label` butonda görünen tür etiketidir (`link_types` sözlüğü), `title` ekibin girdiği başlıktır.
 */
export type ShowcaseLink = ProductDetailLink & { link_type: LinkType; label: string };

/**
 * Vitrin filtreleri (US-3.4.1, US-6.4.1). Sprint'in değerleri sözlük kodu değil, sprint kimliğidir;
 * dönemin değerleri dönem kimliğidir (`public_periods.id`, uuid).
 */
export type FilterKey =
  "category" | "maturity" | "platform" | "source" | "technology" | "sprint" | "period";

/** Sıralama seçenekleri (AC-3.4.1-01): En Yeni, Son Güncellenen, Ada Göre (A–Z). */
export type SortKey = "newest" | "updated" | "name";

/** `count`: seçenekteki Yayında ürün sayısı; yalnızca dönem seçeneklerinde vardır (AC-6.4.1). */
export type FilterOption = { value: string; label: string; count?: number };

/**
 * Filtre seçenekleri; marketplace sözlük tablolarından, sözlükteki sırayla gelir. Sprint seçenekleri
 * `public_showcase_sprints` görünümünden, en yeni sprint önce gelir. Dönem seçenekleri
 * `public_periods` görünümünden, en yeni dönem önce ve yalnızca Yayında ürünü olanlar gelir.
 */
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
 * Vitrin ana listesinin bir dönem bölümü: dönem adı ve seçimle eşleşen, o dönemdeki Yayında ürünlerin
 * tamamı. Bölümler `options.period` sırasıyla (en yeni dönem önce) gelir; ürünü olmayan dönem bölüm olmaz.
 */
export type PeriodSection = {
  period_id: string;
  name: string;
  products: ShowcaseProduct[];
};

/**
 * Vitrin listesinin bir sayfası. Toplam sayı yoktur (`list_public_products` döndürmez); yalnızca
 * sonraki sayfanın olup olmadığı bilinir.
 */
export type ShowcasePage = {
  products: ShowcaseProduct[];
  hasNextPage: boolean;
};
