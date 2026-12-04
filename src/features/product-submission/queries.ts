import "server-only";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { isRejected, PAGE_SIZE, type ListParams } from "./my-products";
import type { MyProductsPage } from "./types";

const COLUMNS = "id, name, category, status, rejection_reason, updated_at" as const;

/**
 * Ürünlerim listesi (AC-1.1.3-01…04): silinmemiş, en son güncellenen üstte, 20'lik sayfa.
 *
 * TODO(Tech Lead): üyelik filtresi — şema belgesine göre product_members.user_id giriş
 * kimliğine (ortak.users.id) bağlı; eşleme Tech Lead'den teyit edilmedi, kimlik tahmin edilmedi.
 * Şimdilik üyelik kısıtı yalnızca RLS'e bırakıldı; teyitle `product_members` ile filtrelenecek.
 */
export async function listMyProducts({
  status,
  page,
}: ListParams): Promise<Result<MyProductsPage>> {
  const supabase = await createClient();
  const from = (page - 1) * PAGE_SIZE;

  let query = supabase
    .schema("marketplace")
    .from("products")
    .select(COLUMNS, { count: "exact" })
    .eq("is_deleted", false)
    .order("updated_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);

  const { data, count, error } = await query;
  if (error) {
    console.error("[product-submission] listMyProducts:", error.message);
    return fail("Ürünleriniz şu an yüklenemiyor.");
  }

  // Yayındaki ürünlerden incelemede bekleyen revizyonu olanlar (AC-1.1.3-03).
  const publishedIds = data.filter((p) => p.status === "published").map((p) => p.id);
  const pending = new Set<string>();
  if (publishedIds.length > 0) {
    const revisions = await supabase
      .schema("marketplace")
      .from("product_revisions")
      .select("product_id")
      .eq("status", "pending")
      .in("product_id", publishedIds);
    if (revisions.error) {
      console.error("[product-submission] listMyProducts revisions:", revisions.error.message);
      return fail("Ürünleriniz şu an yüklenemiyor.");
    }
    revisions.data.forEach((r) => pending.add(r.product_id));
  }

  return ok({
    total: count ?? data.length,
    items: data.map((p) => ({
      id: p.id,
      // Taslakta ad henüz boş olabilir (şema v1: nullable).
      name: p.name ?? "",
      category: p.category ?? "",
      status: p.status,
      updated_at: p.updated_at,
      isRejected: isRejected(p.status, p.rejection_reason),
      hasPendingRevision: pending.has(p.id),
    })),
  });
}
