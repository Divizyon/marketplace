import "server-only";
import { publicEngagementDb } from "./engagement-db";

/** Yayındaki ürünün kaydetme sayacını bir artırır (T-163). Sayılmadıysa `false`; hata yalnız loglanır. */
export async function countProductSave(slug: string): Promise<boolean> {
  const db = await publicEngagementDb();
  const product = await db
    .from("public_products")
    .select("id")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (product.error) console.error("[showcase] countProductSave ürün:", product.error.message);
  if (!product.data?.id) return false;
  const { data, error } = await db.rpc("record_product_save", { p_product_id: product.data.id });
  if (error) console.error("[showcase] countProductSave:", error.message);
  return data === true;
}
