import "server-only";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { get_last_published_at } from "./republish/queries";
import type { PublishedProduct } from "./types";

export async function list_published_products(): Promise<Result<PublishedProduct[]>> {
  await requireProgramTeam();

  const supabase = await createClient();
  // shortcut: Program Ekibi'nin ilk yayındaki ürünler listesinde sayfalama yok.
  const { data, error } = await supabase
    .schema("marketplace")
    .from("products")
    .select("id, name, slug, updated_at, published_at")
    .eq("status", "published")
    .eq("is_deleted", false)
    .order("published_at", { ascending: false });

  if (error) {
    console.error("[review] list_published_products:", error.message);
    return fail("Yayındaki ürünler şu an yüklenemiyor.");
  }

  // Son yayın okunamazsa liste yine gösterilir; yalnızca "Son yayın" satırı düşer (hata loglanır).
  const last = await get_last_published_at(data.map((product) => product.id));
  const last_by_id = last.ok ? last.data : {};

  return ok(
    data.map((product) => ({
      ...product,
      last_published_at: Object.hasOwn(last_by_id, product.id) ? last_by_id[product.id] : null,
    })),
  );
}
