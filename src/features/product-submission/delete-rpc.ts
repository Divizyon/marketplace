/**
 * Taslak ürün silme fonksiyonu (T-005 · US-1.1.4), `divizyon-veri#22`:
 * `delete_draft_product(p_id uuid, p_updated_at timestamptz) returns timestamptz`.
 * `security definer`, kullanıcı içeride `auth.uid()` ile alınır. Koşul: status = 'draft', not is_deleted,
 * updated_at = p_updated_at ve çağıran product_members.is_owner. Koşul tutarsa `is_deleted = true` yapar,
 * aynı işlemde `activity_log`'a 'deleted' yazar ve yeni `updated_at`'i döner; tutmazsa null döner.
 * Uygulama `products` ve `activity_log` tablolarına doğrudan YAZMAZ.
 */
import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";

export type DeleteDraftProductArgs = {
  p_id: string;
  /** Sayfa yüklendiğindeki `updated_at`, veritabanından geldiği gibi (mikro saniye korunur). */
  p_updated_at: string;
};

type DatabaseWithDeleteFunction = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Functions"> & {
    Functions: Database["marketplace"]["Functions"] & {
      delete_draft_product: { Args: DeleteDraftProductArgs; Returns: string | null };
    };
  };
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** `updatedAt` silmeden sonraki yeni `updated_at`; null: koşul tutmadı (çakışma ya da yetkisizlik), hata değildir. */
export type DeleteRpcResult =
  { ok: true; updatedAt: string | null } | { ok: false; error: PostgrestError };

export async function deleteDraftProductRpc(
  supabase: ServerClient,
  args: DeleteDraftProductArgs,
): Promise<DeleteRpcResult> {
  // shortcut: database.types.ts henüz bu fonksiyonu içermiyor (`npm run db:types` bekleniyor); tipler gelince cast ve DatabaseWithDeleteFunction silinir.
  const { data, error } = await (supabase as unknown as SupabaseClient<DatabaseWithDeleteFunction>)
    .schema("marketplace")
    .rpc("delete_draft_product", args);
  return error ? { ok: false, error } : { ok: true, updatedAt: data ?? null };
}
