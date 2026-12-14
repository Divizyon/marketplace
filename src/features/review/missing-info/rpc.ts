/**
 * `marketplace.fill_product_missing_info` RPC erişimi (T-085 · CU-z8r3feb5en).
 *
 * Veri PR'ı (divizyon-veri `20261215140000_marketplace_donem_toplu_atama`) imzaya `p_period_id uuid default null`
 * ekledi. `src/lib/database.types.ts` yalnızca Tech Lead onayıyla, `D:\Divizyon\db\` altındaki şema Markdown
 * dosyalarına göre elle güncelleneceğinden (Supabase CLI kullanılmaz) bu task'ta değiştirilmez; yerel tip
 * genişletmesi bu dosyada tutulur. Üretilen tipe girince bu dosya kaldırılır.
 */
import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";

export type FillProductMissingInfoArgs = {
  p_product_ids: string[];
  p_team_id?: string;
  p_sprint_id?: number;
  p_maturity?: string;
  p_period_id?: string;
};

export type FillProductMissingInfoRow = {
  product_id: string;
  result: string;
  updated_at: string | null;
};

type DatabaseWithPeriodAssign = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Functions"> & {
    Functions: Omit<Database["marketplace"]["Functions"], "fill_product_missing_info"> & {
      fill_product_missing_info: {
        Args: FillProductMissingInfoArgs;
        Returns: FillProductMissingInfoRow[];
      };
    };
  };
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export async function fillProductMissingInfoRpc(
  supabase: ServerClient,
  args: FillProductMissingInfoArgs,
): Promise<{ data: FillProductMissingInfoRow[] | null; error: PostgrestError | null }> {
  const { data, error } = await (supabase as unknown as SupabaseClient<DatabaseWithPeriodAssign>)
    .schema("marketplace")
    .rpc("fill_product_missing_info", args);
  return { data, error };
}
