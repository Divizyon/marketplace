/**
 * ⚠️ TAHMİNİ İMZA — taslak ürün silme fonksiyonu (T-005 · US-1.1.4)
 *
 * TAHMİNİ İMZA, db:types gerçeğini getirince cast silinir.
 *
 * `delete_draft_product` veritabanında ve `lib/database.types.ts`'te HENÜZ YOK. Tech Lead tarifi
 * (`divizyon-veri`'ye PR olarak girecek): `security definer`, kullanıcı içeride `auth.uid()` ile alınır.
 * Koşul: status = 'draft', not is_deleted, updated_at = p_updated_at ve çağıran product_members.is_owner.
 * Koşul tutarsa `is_deleted = true` yapar ve aynı işlemde `activity_log`'a 'deleted' yazar; tutmazsa
 * null döner. Uygulama `products` ve `activity_log` tablolarına doğrudan YAZMAZ.
 *
 * Parametre adları Tech Lead'den. DÖNÜŞ TİPİ TAHMİNDİR: başarıda silinen ürünün id'si (uuid), koşul
 * tutmazsa null. Tech Lead netleştirince değişir; derleyici yalnızca bu dosyayı gösterir.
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

/** `deletedId` null: koşul tutmadı (çakışma ya da yetkisizlik); hata değildir. */
export type DeleteRpcResult =
  { ok: true; deletedId: string | null } | { ok: false; error: PostgrestError };

export async function deleteDraftProductRpc(
  supabase: ServerClient,
  args: DeleteDraftProductArgs,
): Promise<DeleteRpcResult> {
  // Gerçek tipler gelince bu cast kalkar (dosya başındaki nota bakın).
  const { data, error } = await (supabase as unknown as SupabaseClient<DatabaseWithDeleteFunction>)
    .schema("marketplace")
    .rpc("delete_draft_product", args);
  return error ? { ok: false, error } : { ok: true, deletedId: data ?? null };
}
