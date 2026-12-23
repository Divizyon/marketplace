/**
 * `marketplace.get_product_activity_log` RPC sarmalayıcısı (divizyon-veri#291, CU-z8r3fed2vj).
 *
 * TODO(CU-z8r3fed2vj): `src/lib/database.types.ts` yeniden üretilip `get_product_activity_log`
 * tipleri gelince bu dar tipli sarmalayıcı kaldırılacak.
 */
import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";
import type { ProductActivityLogRow } from "./types";

export type GetProductActivityLogArgs = {
  p_product_id: string;
  p_limit?: number;
  p_before_id?: number | null;
};

type DatabaseWithProductActivityLog = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Functions"> & {
    Functions: Omit<Database["marketplace"]["Functions"], "get_product_activity_log"> & {
      get_product_activity_log: {
        Args: GetProductActivityLogArgs;
        Returns: ProductActivityLogRow[];
      };
    };
  };
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

function marketplace(supabase: ServerClient) {
  return (supabase as unknown as SupabaseClient<DatabaseWithProductActivityLog>).schema(
    "marketplace",
  );
}

/**
 * Ürün işlem geçmişini en yeni üstte okur (`p_before_id` ile sayfalama, en çok 100).
 * Maskeleme veritabanı RPC'si tarafından yapılır; dönen `actor_name` ve `actor_is_masked`
 * alanları değiştirilmeden iletilir. Yetkisiz çağrıda Postgres `42501` döner.
 */
export async function getProductActivityLogRpc(
  supabase: ServerClient,
  args: GetProductActivityLogArgs,
): Promise<{ data: ProductActivityLogRow[] | null; error: PostgrestError | null }> {
  const payload: GetProductActivityLogArgs = {
    p_product_id: args.p_product_id,
    ...(args.p_limit !== undefined ? { p_limit: args.p_limit } : {}),
    ...(args.p_before_id !== undefined ? { p_before_id: args.p_before_id } : {}),
  };
  const { data, error } = await marketplace(supabase).rpc("get_product_activity_log", payload);
  return { data, error };
}
