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
