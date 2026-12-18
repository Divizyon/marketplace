import "server-only";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { ok, type Result } from "@/shared/result";
import { read_failure } from "./queries";
import { is_uuid } from "./schemas";
import type { CollectionStats, StatsRange } from "./stats";

/**
 * Koleksiyonun erişim toplamları (T-132 · AC-8.2.4-02), kullanıcının oturumuyla. Toplama
 * veritabanındadır (`get_collection_access_stats`): ilk satır ziyaretlerdir (`product_id` boş), sonra
 * en çok açılandan aza ürünler gelir. Koleksiyon yoksa satır dönmez, sonuç `null` olur.
 */
export async function get_collection_stats(
  collection_id: string,
  range: StatsRange,
): Promise<Result<CollectionStats | null>> {
  await requireProgramTeam();
  if (!is_uuid(collection_id)) return ok(null);
  const supabase = await createClient();
  const { data, error } = await supabase.schema("marketplace").rpc("get_collection_access_stats", {
    p_collection_id: collection_id,
    p_days: range.days ?? undefined,
  });
  if (error) return read_failure("get_collection_access_stats", error);
  const visits = data.find((row) => !row.product_id);
  if (!visits) return ok(null);
  return ok({
    page: visits.page,
    qr: visits.qr,
    embed: visits.embed,
    products: data.flatMap(({ product_id, name, opens }) =>
      product_id ? [{ product_id, name, opens }] : [],
    ),
  });
}
