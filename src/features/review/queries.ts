import "server-only";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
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

  return ok(data);
}
