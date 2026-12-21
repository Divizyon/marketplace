import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/server";
import { PUBLIC_CACHE_LIFE, SHOWCASE_TAGS } from "@/shared/cache/tags";
import { fail, ok, type Result } from "@/shared/result";

/**
 * Vitrinde ürünün yanında gösterilen dönem (US-6.3.3): yalnız ad. Etiket düz metindir, bağlantı
 * değildir: vitrin dönem sekmesi ve `?period=` adresi kalktı, dönemler ana listede bölüm olarak
 * görünür (21 Ara kararı).
 */
export type ShowcasePeriod = { name: string };

/**
 * Ürünlerin dönemleri (AC-6.3.3-01): ürün kimliği → dönem. Dönemi olmayan ya da adı çözülemeyen
 * ürün haritada yer almaz, etiketi çizilmez. Yalnızca ziyaretçiye açık görünümler okunur:
 * `public_products.period_id` ve `public_periods` (silinmiş dönem görünümde yoktur).
 * Okuma hatası vitrini bozmaz: hata loglanır, çağıran etiketsiz devam eder.
 */
async function readProductPeriodsCached(
  ids: readonly string[],
): Promise<[string, ShowcasePeriod][]> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.products, SHOWCASE_TAGS.dictionaries);

  const db = (await createPublicClient()).schema("marketplace");
  const products = await db
    .from("public_products")
    .select("id, period_id")
    .in("id", ids)
    .not("period_id", "is", null);

  if (products.error) {
    console.error("[showcase] listProductPeriods ürünler:", products.error.message);
    throw new Error(products.error.message);
  }

  const periodByProduct = new Map<string, string>();
  for (const { id, period_id } of products.data) {
    if (id && period_id) periodByProduct.set(id, period_id);
  }
  if (periodByProduct.size === 0) return [];

  const names = await db
    .from("public_periods")
    .select("id, name")
    .in("id", [...new Set(periodByProduct.values())]);

  if (names.error) {
    console.error("[showcase] listProductPeriods dönemler:", names.error.message);
    throw new Error(names.error.message);
  }

  const nameById = new Map<string, string>();
  for (const { id, name } of names.data) {
    const trimmed = name?.trim();
    if (id && trimmed) nameById.set(id, trimmed);
  }
  const entries: [string, ShowcasePeriod][] = [];
  for (const [productId, periodId] of periodByProduct) {
    const name = nameById.get(periodId);
    if (name) entries.push([productId, { name }]);
  }
  return entries;
}

export async function listProductPeriods(
  productIds: readonly string[],
): Promise<Result<Map<string, ShowcasePeriod>>> {
  const ids = [...new Set(productIds)].sort();
  if (ids.length === 0) return ok(new Map());

  try {
    return ok(new Map(await readProductPeriodsCached(ids)));
  } catch {
    return fail("Dönem bilgisi şu an okunamıyor.");
  }
}
