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
