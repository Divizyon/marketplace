import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/server";
import { PUBLIC_CACHE_LIFE, SHOWCASE_TAGS } from "@/shared/cache/tags";

async function readProductViewsCached(ids: readonly string[]): Promise<[string, number][]> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.products);

  const { data, error } = await (
    await createPublicClient()
  )
    .schema("marketplace")
    .from("public_product_views_30d")
    .select("product_id, views_30d")
    .in("product_id", ids);

  if (error) {
    console.error("[showcase] listProductViews:", error.message);
    throw new Error(error.message);
  }
  const views = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const { product_id, views_30d } of data ?? []) {
    if (product_id) views.set(product_id, Number(views_30d ?? 0));
  }
  return [...views.entries()];
}

/**
 * Ürünlerin son 30 günlük görüntülenmesi (T-140): ürün kimliği → sayı. Sayı `public_product_views_30d`
 * görünümünden okunur (yalnız Yayında ürünler); görünümde olmayan ürün 0 sayılır. Sayım
 * `/api/product-view` ile aynı tarayıcıdan günde bir kez yapılır.
 *
 * Okuma hatası sayfayı bozmaz: hata loglanır, `null` döner ve çağıran göz ikonunu çizmez.
 */
export async function listProductViews(
  productIds: readonly string[],
): Promise<Map<string, number> | null> {
  const ids = [...new Set(productIds)].sort();
  if (ids.length === 0) return new Map();

  try {
    return new Map(await readProductViewsCached(ids));
  } catch {
    return null;
  }
}
