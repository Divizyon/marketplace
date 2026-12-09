import "server-only";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { get_last_published_at } from "./republish/queries";
import type { ArchivedProduct, PublishedProduct } from "./types";

const PRODUCT_COLUMNS = "id, name, slug, updated_at, published_at, maturity" as const;

export async function list_published_products(): Promise<Result<PublishedProduct[]>> {
  await requireProgramTeam();

  const supabase = await createClient();
  // shortcut: Program Ekibi'nin ilk yayındaki ürünler listesinde sayfalama yok.
  const { data, error } = await supabase
    .schema("marketplace")
    .from("products")
    .select(`${PRODUCT_COLUMNS}, product_revisions(status)`)
    .eq("status", "published")
    .eq("is_deleted", false)
    .eq("product_revisions.status", "pending")
    .order("published_at", { ascending: false });

  if (error) {
    console.error("[review] list_published_products:", error.message);
    return fail("Yayındaki ürünler şu an yüklenemiyor.");
  }

  const last = await get_last_published_at(data.map(({ id }) => id));
  const last_by_id = last.ok ? last.data : {};
  return ok(
    data.map(({ product_revisions, ...product }) => ({
      ...product,
      has_pending_revision: product_revisions.length > 0,
      last_published_at: last_by_id[product.id] ?? null,
    })),
  );
}

export async function list_archived_products(): Promise<Result<ArchivedProduct[]>> {
  await requireProgramTeam();

  const supabase = await createClient();
  // shortcut: yayındaki ürünler listesi gibi sayfalama yok.
  const { data, error } = await supabase
    .schema("marketplace")
    .from("products")
    .select(PRODUCT_COLUMNS)
    .eq("status", "archived")
    .eq("is_deleted", false)
    .order("updated_at", { ascending: false });

  if (error) {
    console.error("[review] list_archived_products:", error.message);
    return fail("Arşivlenmiş ürünler şu an yüklenemiyor.");
  }

  return ok(data);
}
