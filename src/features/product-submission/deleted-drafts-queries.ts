import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getProductActivityLogRpc } from "@/shared/activity-log/rpc";
import { fail, ok, type Result } from "@/shared/result";

export type DeletedDraftEntry = {
  product_id: string;
  product_name: string | null;
  deleted_by_name: string | null;
  deleted_by_is_masked: boolean;
  deleted_at: string;
};

const READ_ERROR = "Silinen taslaklar şu an okunamadı. Sayfayı yenileyip tekrar dene.";
const MAX_DELETED_DRAFTS = 50;

/**
 * Kullanıcının ürün ekibinde bulunduğu ve silinmiş (`is_deleted = true`, `status = 'draft'`)
 * taslakları listeler (AC-1.1.4-05, CU-z8r3fed2vj).
 *
 * Silen kişi ve silme tarihi `marketplace.get_product_activity_log` RPC'sindeki `deleted`
 * kaydından okunur; ürün adı `marketplace.products` üzerinden gelir (`products` ve
 * `product_members` okuma politikaları üyenin silinmiş kayıtlarını okumasına izin verir).
 */
export async function listDeletedDrafts(userId: string): Promise<Result<DeletedDraftEntry[]>> {
  const supabase = await createClient();
  const mp = supabase.schema("marketplace");

  const { data: memberships, error: memberError } = await mp
    .from("product_members")
    .select("product_id")
    .eq("user_id", userId);

  if (memberError) {
    console.error("[product-submission] listDeletedDrafts · product_members:", memberError.message);
    return fail(READ_ERROR);
  }

  const productIds = [...new Set((memberships ?? []).map((row) => row.product_id))];
  if (productIds.length === 0) return ok([]);

  const { data: deletedProducts, error: productsError } = await mp
    .from("products")
    .select("id, name, updated_at")
    .in("id", productIds)
    .eq("status", "draft")
    .eq("is_deleted", true)
    .order("updated_at", { ascending: false })
    .limit(MAX_DELETED_DRAFTS);

  if (productsError) {
    console.error("[product-submission] listDeletedDrafts · products:", productsError.message);
    return fail(READ_ERROR);
  }

  if (!deletedProducts || deletedProducts.length === 0) return ok([]);

  const entries = await Promise.all(
    deletedProducts.map(async (product): Promise<DeletedDraftEntry> => {
      const { data: logs, error: logError } = await getProductActivityLogRpc(supabase, {
        p_product_id: product.id,
        p_limit: 50,
      });

      if (logError) {
        console.error(
          "[product-submission] listDeletedDrafts · get_product_activity_log:",
          logError.code,
          logError.message,
        );
      }

      const deletedLog = (logs ?? []).find((row) => row.action === "deleted") ?? null;

      return {
        product_id: product.id,
        product_name: product.name,
        deleted_by_name: deletedLog?.actor_name ?? null,
        deleted_by_is_masked: deletedLog?.actor_is_masked ?? false,
        deleted_at: deletedLog?.created_at ?? product.updated_at,
      };
    }),
  );

  entries.sort((a, b) => Date.parse(b.deleted_at) - Date.parse(a.deleted_at));
  return ok(entries);
}
