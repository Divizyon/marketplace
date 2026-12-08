/**
 * Ürün bağlantı türleri (T-058). Kodlar AGENTS.md · Alan sözlüğü'ndendir; Türkçe etiketler
 * `marketplace.link_types` tablosundan okunur. Ürün ekibi ve Program Ekibi aynı kümeyi kullanır;
 * `features/product-submission/links-types.ts` buradan yeniden dışa açar.
 */
export const LINK_TYPES = ["live_demo", "app_store", "play_store", "source_code", "docs"] as const;

export type LinkType = (typeof LINK_TYPES)[number];
