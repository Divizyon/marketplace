/**
 * `marketplace.unarchive_selection` erişimi (T-170 · CU-z8r3fee6bw).
 *
 * Veri PR'ı (divizyon-veri `feature/CU-z8r3fee6bw-secki-baslik`) imzaya `p_title text default null` ekliyor:
 * başlık değişikliği ve geri getirme tek işlemde yapılır. `src/lib/database.types.ts` yalnızca Tech Lead
 * onayıyla güncellendiğinden bu task'ta değiştirilmez; yerel tip genişletmesi burada tutulur
 * (`features/review/missing-info/rpc.ts` kalıbı). Üretilen tipe girince bu dosya kaldırılır.
 */
import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";

export type UnarchiveSelectionArgs = {
  p_id: string;
  p_updated_at: string;
  p_title?: string;
};

type DatabaseWithUnarchiveTitle = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Functions"> & {
    Functions: Omit<Database["marketplace"]["Functions"], "unarchive_selection"> & {
      unarchive_selection: {
        Args: UnarchiveSelectionArgs;
        Returns: string | null;
      };
    };
  };
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export async function unarchiveSelectionRpc(
  supabase: ServerClient,
  args: UnarchiveSelectionArgs,
): Promise<{ data: string | null; error: PostgrestError | null }> {
  const { data, error } = await (supabase as unknown as SupabaseClient<DatabaseWithUnarchiveTitle>)
    .schema("marketplace")
    .rpc("unarchive_selection", args);
  return { data, error };
}
