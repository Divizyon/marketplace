/** Profildeki koleksiyon afişi (T-194): kişinin en az bir ürününün yer aldığı yayındaki koleksiyon. */
export type ProfileCollection = {
  id: string;
  slug: string;
  title: string;
  cover_url: string | null;
  /** Koleksiyondaki bütün ürünlerin sayısı. */
  product_count: number;
  /** Kişinin bu koleksiyondaki ürünlerinin adları, koleksiyon sırasıyla. */
  product_names: string[];
};

/** `public_collections` satırı; görünüm yalnız yayındaki koleksiyonu döndürür. */
export type CollectionRow = {
  id: string | null;
  slug: string | null;
  title: string | null;
  cover_path: string | null;
};

/** `public_collection_products` satırı, `position` sırasıyla. */
export type CollectionProductRow = { collection_id: string | null; product_id: string | null };

type OwnProduct = { product_id: string; card: { name: string; coverUrl?: string | null } };

/**
 * Koleksiyon afişlerini kurar; en çok ürünü olan koleksiyon önce, eşitlikte başlık sırası. Yüklenmiş
 * kapağı olmayan koleksiyona kişinin oradaki ilk kapaklı ürününün görseli kapak olur.
 */
export function buildProfileCollections(
  rows: readonly CollectionRow[],
  members: readonly CollectionProductRow[],
  own_products: readonly OwnProduct[],
  cover_urls: ReadonlyMap<string, string | null>,
): ProfileCollection[] {
  const own = new Map(own_products.map((p) => [p.product_id, p.card]));
  return rows
    .flatMap(({ id, slug, title, cover_path }) => {
      if (!id || !slug || !title) return [];
      const product_ids = members.flatMap((m) =>
        m.collection_id === id && m.product_id ? [m.product_id] : [],
      );
      const cards = product_ids.flatMap((product_id) => own.get(product_id) ?? []);
      if (cards.length === 0) return [];
      return [
        {
          id,
          slug,
          title,
          cover_url:
            (cover_path && cover_urls.get(cover_path)) ||
            cards.find((c) => c.coverUrl)?.coverUrl ||
            null,
          product_count: product_ids.length,
          product_names: cards.map((c) => c.name),
        },
      ];
    })
    .sort(
      (a, b) =>
        b.product_names.length - a.product_names.length || a.title.localeCompare(b.title, "tr-TR"),
    );
}
