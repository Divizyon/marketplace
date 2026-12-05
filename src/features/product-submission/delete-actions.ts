"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireProductOwner } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/shared/result";
import { deleteDraftProductRpc } from "./delete-rpc";
import { isUuid } from "./team-schemas";

// "use server" dosyası yalnızca async fonksiyon dışa açabilir; mesajlar bu yüzden yerel.
const DELETE_MESSAGES = {
  invalidRequest: "İstek geçersiz. Sayfayı yenileyip tekrar deneyin.",
  conflictOrForbidden:
    "Ürün başka bir oturumda değişmiş olabilir ya da silme yetkiniz yok. Sayfayı yenileyip tekrar deneyin.",
  deleteFailed: "Ürün şu an silinemedi. Lütfen tekrar deneyin.",
} as const;

// Veritabanından geldiği gibi geçirilecek (mikro saniye korunur); yalnızca biçim denetlenir.
const TIMESTAMPTZ = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:?\d{2})?)$/;

/**
 * Taslak ürün silme (T-005 · US-1.1.4). Yazma kalıbı: team-actions.ts.
 *  1) kimlik biçimi, oturum (requireUser), yetki (requireProductOwner · AC-1.1.4-01)
 *  2) beklenen `updated_at` doğrulaması (sayfa yüklendiğindeki değer, istemciden gelir)
 *  3) veritabanı fonksiyonu (delete-rpc.ts): `is_deleted` işareti ve işlem kaydı (AC-1.1.4-05) tek
 *     işlemde yazılır; tablolara doğrudan yazılmaz. Koşul tutmazsa (durum, sürüm ya da sahiplik) null döner.
 *
 * Kullanıcı kimliği formdan alınmaz; fonksiyon oturumdaki kullanıcıyı (auth.uid()) kullanır.
 * Başarıda Ürünlerim'e yönlendirir; `?deleted=1` başarı bildirimi içindir (AC-1.1.4-03, ekranda gösterme sonraki iş).
 */
export async function deleteDraftProduct(
  productId: string,
  expectedUpdatedAt: string,
): Promise<FormState> {
  // Kimlik biçimi oturumdan önce: geçersiz değer requireProductOwner'ın veritabanı çağrısına gitmesin.
  if (!isUuid(productId)) return { error: DELETE_MESSAGES.invalidRequest };
  await requireUser(`/products/${productId}`);
  await requireProductOwner(productId);

  if (!isTimestamptz(expectedUpdatedAt)) return { error: DELETE_MESSAGES.invalidRequest };

  const supabase = await createClient();
  const result = await deleteDraftProductRpc(supabase, {
    p_id: productId,
    p_updated_at: expectedUpdatedAt,
  });
  if (!result.ok) {
    log(result.error);
    return {
      error:
        result.error.code === "42501"
          ? DELETE_MESSAGES.conflictOrForbidden
          : DELETE_MESSAGES.deleteFailed,
    };
  }
  // null: çakışma ya da yetkisizlik; ikisi tek mesajla bildirilir.
  if (result.deletedId === null) return { error: DELETE_MESSAGES.conflictOrForbidden };

  revalidatePath("/products");
  redirect("/products?deleted=1");
}

function isTimestamptz(value: unknown): value is string {
  return typeof value === "string" && TIMESTAMPTZ.test(value) && !Number.isNaN(Date.parse(value));
}

function log(error: PostgrestError) {
  console.error("[product-submission] delete_draft_product:", error.message);
}
