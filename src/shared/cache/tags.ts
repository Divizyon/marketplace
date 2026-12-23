import { revalidateTag, updateTag } from "next/cache";

/**
 * Vitrin `"use cache"` etiketleri ve süre sabitleri.
 *
 * Geçersiz kılma:
 * - Server Action içinden `updateTag` kullanan `expireShowcase*` yardımcıları çağrılır
 *   (hemen süresi dolar, read-your-own-writes).
 * - Route Handler içinden `revalidateTag(tag, "max")` kullanan `revalidateShowcase*`
 *   yardımcıları çağrılır.
 *
 * Bu dosyaya `"use server"` eklenmez; yalnızca sunucu tarafı yardımcıları içerir.
 */
export const SHOWCASE_TAGS = {
  products: "showcase:products",
  productBySlug: (slug: string) => `showcase:product:${slug}`,
  productById: (id: string) => `showcase:product-id:${id}`,
  dictionaries: "showcase:dictionaries",
  collections: "showcase:collections",
  collectionBySlug: (slug: string) => `showcase:collection:${slug}`,
  collectionById: (id: string) => `showcase:collection-id:${id}`,
} as const;

/** Herkese açık vitrin verileri için önbellek süresi (saniye). */
export const PUBLIC_CACHE_LIFE = { stale: 60, revalidate: 300, expire: 3600 } as const;

/**
 * İmzalı Storage URL'si döndüren `"use cache"` fonksiyonları için önbellek süresi (saniye).
 * `expire` (210 sn), `SIGNED_URL_TTL_SECONDS` (300 sn) değerinin kesinlikle altındadır;
 * böylece önbellekten süresi dolmuş imzalı URL dönmez.
 */
export const SIGNED_CACHE_LIFE = { stale: 60, revalidate: 120, expire: 210 } as const;

/**
 * Server Action: ürün vitrin önbelleğini hemen geçersiz kılar (`updateTag`).
 */
export function expireShowcaseProducts(opts?: {
  id?: string;
  ids?: readonly string[];
  slug?: string | null;
  includeCollections?: boolean;
}): void {
  updateTag(SHOWCASE_TAGS.products);
  const ids = new Set<string>();
  if (opts?.id) ids.add(opts.id);
  if (opts?.ids) {
    for (const id of opts.ids) {
      if (id) ids.add(id);
    }
  }
  for (const id of ids) updateTag(SHOWCASE_TAGS.productById(id));
  if (opts?.slug) updateTag(SHOWCASE_TAGS.productBySlug(opts.slug));
  if (opts?.includeCollections) updateTag(SHOWCASE_TAGS.collections);
}

/**
 * Server Action: koleksiyon vitrin önbelleğini hemen geçersiz kılar (`updateTag`).
 */
export function expireShowcaseCollections(opts?: { id?: string; slug?: string | null }): void {
  updateTag(SHOWCASE_TAGS.collections);
  if (opts?.id) updateTag(SHOWCASE_TAGS.collectionById(opts.id));
  if (opts?.slug) updateTag(SHOWCASE_TAGS.collectionBySlug(opts.slug));
}

/**
 * Server Action: vitrin sözlük önbelleğini hemen geçersiz kılar (`updateTag`).
 */
export function expireShowcaseDictionaries(): void {
  updateTag(SHOWCASE_TAGS.dictionaries);
}

/**
 * Route Handler: koleksiyon vitrin önbelleğini `"max"` profiliyle geçersiz kılar (`revalidateTag`).
 */
export function revalidateShowcaseCollections(opts?: { id?: string; slug?: string | null }): void {
  revalidateTag(SHOWCASE_TAGS.collections, "max");
  if (opts?.id) revalidateTag(SHOWCASE_TAGS.collectionById(opts.id), "max");
  if (opts?.slug) revalidateTag(SHOWCASE_TAGS.collectionBySlug(opts.slug), "max");
}
