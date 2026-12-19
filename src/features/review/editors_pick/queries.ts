import "server-only";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";

/**
 * Ürün Editörün seçimi mi (T-137)? `public_editors_picks` yalnız Yayında ürünleri taşır; inceleme
 * sayfası formu yalnız Yayında üründe gösterdiği için bu yeterlidir.
 */
export async function get_editors_pick(product_id: string): Promise<Result<boolean>> {
  const { data, error } = await (
    await createClient()
  )
    .schema("marketplace")
    .from("public_editors_picks")
    .select("product_id")
    .eq("product_id", product_id)
    .maybeSingle();

  if (error) {
    console.error("[review] editörün seçimi okuma:", error.message);
    return fail("Editörün seçimi işareti şu an okunamıyor.");
  }
  return ok(data !== null);
}
