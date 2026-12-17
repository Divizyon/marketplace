import type { ProductCardPlatform } from "@/shared/product-card/ProductCard";
import type { Maturity } from "@/shared/product-status";
import type { CollectionColorTheme } from "./color-theme";

/** Ziyaretçiye açık koleksiyon (`public_collections`): yalnız yayında ve tarih aralığında olan. */
export type PublicCollection = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  /** Güvenli Markdown alt kümesiyle gösterilir (`MarkdownDescription`). */
  story_markdown: string | null;
  /** `null`: ziyaretçinin kendi teması. */
  color_theme: CollectionColorTheme | null;
  kind: string;
  allow_embed: boolean;
  /** Kapağın imzalı adresi; kapak yoksa ya da imzalanamadıysa `null`. */
  cover_url: string | null;
};

/** Koleksiyon kartı: ürünün herkese açık alanları ve yalnız bu koleksiyona ait küratör notu. */
export type PublicCollectionProduct = {
  id: string;
  slug: string;
  name: string;
  summary: string;
  category: string;
  maturity: Maturity | null;
  platforms: ProductCardPlatform[];
  cover_url: string | null;
  curator_note: string | null;
  archived: boolean;
};

export const COLLECTION_FILTER_KEYS = ["category", "maturity", "platform"] as const;
export type CollectionFilterKey = (typeof COLLECTION_FILTER_KEYS)[number];

export type CollectionFilterOption = { value: string; label: string };
export type CollectionFilterOptions = Record<CollectionFilterKey, CollectionFilterOption[]>;

/** Adresten okunan seçim. `q` boşsa arama yok; `page` 1'den başlar. */
export type CollectionQuery = Record<CollectionFilterKey, string[]> & { q: string; page: number };

export type PublicCollectionPage = {
  query: CollectionQuery;
  options: CollectionFilterOptions;
  /** Bu sayfadaki ürünler, koleksiyon sırasıyla. */
  products: PublicCollectionProduct[];
  /** Koleksiyondaki bütün ürünler. */
  total: number;
  /** Arama ve filtrelerle eşleşen ürünler. */
  matched: number;
  page_count: number;
};

export const PUBLIC_COLLECTION_LOAD_FAILED = "Koleksiyon şu an yüklenemiyor. Sayfayı yenile.";
