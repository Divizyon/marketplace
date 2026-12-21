import "server-only";
import { createClient } from "@/lib/supabase/server";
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
export async function listProductPeriods(
  productIds: readonly string[],
): Promise<Result<Map<string, ShowcasePeriod>>> {
  const periods = new Map<string, ShowcasePeriod>();
  const ids = [...new Set(productIds)];
  if (ids.length === 0) return ok(periods);

  const db = (await createClient()).schema("marketplace");
  const products = await db
    .from("public_products")
    .select("id, period_id")
    .in("id", ids)
    .not("period_id", "is", null);

  if (products.error) {
    console.error("[showcase] listProductPeriods ürünler:", products.error.message);
    return fail("Dönem bilgisi şu an okunamıyor.");
  }

  const periodByProduct = new Map<string, string>();
  for (const { id, period_id } of products.data) {
    if (id && period_id) periodByProduct.set(id, period_id);
  }
  if (periodByProduct.size === 0) return ok(periods);

  const names = await db
    .from("public_periods")
    .select("id, name")
    .in("id", [...new Set(periodByProduct.values())]);

  if (names.error) {
    console.error("[showcase] listProductPeriods dönemler:", names.error.message);
    return fail("Dönem bilgisi şu an okunamıyor.");
  }

  const nameById = new Map<string, string>();
  for (const { id, name } of names.data) {
    const trimmed = name?.trim();
    if (id && trimmed) nameById.set(id, trimmed);
  }
  for (const [productId, periodId] of periodByProduct) {
    const name = nameById.get(periodId);
    if (name) periods.set(productId, { name });
  }
  return ok(periods);
}
