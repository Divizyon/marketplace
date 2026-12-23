"use server";

import { revalidatePath } from "next/cache";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { expireShowcaseProducts } from "@/shared/cache/tags";
import type { FormState } from "@/shared/result";

/**
 * Editörün seçimi işareti (T-137): yalnız Program Ekibi, yalnız Yayında üründe işaretler; kaldırma her
 * durumda olur. Sözleşme: divizyon-veri `set_product_editors_pick(uuid, boolean)`.
 *  - aynı değer yazılmaz, mevcut durum döner (mükerrer tıklama kayıt üretmez)
 *  - ürün yok, silinmiş ya da Yayında değilse `null`
 * Ürünün sürümü (`updated_at`) değişmez; vitrin ana sayfası işareti hemen okur.
 */
export async function set_editors_pick(
  product_id: string,
  _state: FormState,
  form_data: FormData,
): Promise<FormState> {
  await requireProgramTeam();
  const value = form_data.get("is_editors_pick");
  if (value !== "true" && value !== "false") return { error: "Evet ya da Hayır seçin." };

  const supabase = await createClient();
  const { data, error } = await supabase.schema("marketplace").rpc("set_product_editors_pick", {
    p_product_id: product_id,
    p_is_pick: value === "true",
  });

  if (error?.code === "42501")
    return { error: "Editörün seçimi işaretini değiştirme yetkiniz yok." };
  if (error) {
    console.error("[review] editörün seçimi:", error.message);
    return { error: "Editörün seçimi işareti kaydedilemedi. Lütfen tekrar deneyin." };
  }
  if (data === null) {
    return { error: "Yalnız Yayında ürün işaretlenebilir. Sayfayı yenileyip tekrar deneyin." };
  }

  revalidatePath(`/review/${product_id}`);
  revalidatePath("/");
  expireShowcaseProducts({ id: product_id });
  return { success: true };
}
