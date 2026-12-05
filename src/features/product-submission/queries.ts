import "server-only";
import type { Tables } from "@/lib/database.types";
import type { ProductStatus } from "@/shared/product-status";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { isRejected, PAGE_SIZE, type ListParams } from "./my-products";
import { LIVE_ELIGIBLE_LINK_TYPES } from "./schemas";
import type { MyProductsPage, ProductFormOptions, SelectOption } from "./types";

// product_members!inner: yalnızca kullanıcının üyesi olduğu ürünler (AC-1.1.3-01).
const COLUMNS =
  "id, name, category, status, rejection_reason, updated_at, product_members!inner(user_id)" as const;

/**
 * Ürünlerim listesi (AC-1.1.3-01…04): silinmemiş, en son güncellenen üstte, 20'lik sayfa.
 *
 * Üyelik süzmesi liste kapsamıdır, yetki kontrolü değil; `userId` sayfada `requireUser`'dan gelir.
 */
export async function listMyProducts(
  userId: string,
  { status, page }: ListParams,
): Promise<Result<MyProductsPage>> {
  const supabase = await createClient();
  const from = (page - 1) * PAGE_SIZE;

  let query = supabase
    .schema("marketplace")
    .from("products")
    .select(COLUMNS, { count: "exact" })
    .eq("is_deleted", false)
    .eq("product_members.user_id", userId)
    .order("updated_at", { ascending: false })
    .order("id") // sayfalama kaymasın diye ikinci sıralama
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
      // Üretilen tipte check kısıtlı kolon string gelir; değer kümesini veritabanı kısıtı garanti eder.
      status: p.status as ProductStatus,
      updated_at: p.updated_at,
      isRejected: isRejected(p.status as ProductStatus, p.rejection_reason),
      hasPendingRevision: pending.has(p.id),
    })),
  });
}

/**
 * Kayıt formunun seçenekleri (AC-1.1.1-02). Değerler koda yazılmaz; marketplace sözlük tablolarından
 * ve partners tablosundan okunur. Okuma kalıbı: showcase/queries.ts.
 */
export async function listProductFormOptions(): Promise<Result<ProductFormOptions>> {
  const supabase = await createClient();
  const db = supabase.schema("marketplace");
  const dictionary = (table: "categories" | "platforms" | "sources" | "technologies") =>
    db.from(table).select("code, label").order("position");

  const [categories, platforms, sources, technologies, partners, maturityLevels] =
    await Promise.all([
      dictionary("categories"),
      dictionary("platforms"),
      dictionary("sources"),
      dictionary("technologies"),
      db.from("partners").select("id, name").order("name"),
      // AC-1.4.1-01: seviyeler ve açıklamaları; açıklama boş olabilir.
      db.from("maturity_levels").select("code, label, description").order("position"),
    ]);

  const failed = [categories, platforms, sources, technologies, partners, maturityLevels].find(
    (r) => r.error,
  );
  if (failed?.error) {
    console.error("[product-submission] listProductFormOptions:", failed.error.message);
    return fail("Form seçenekleri şu an yüklenemiyor.");
  }

  const toOptions = (rows: { code: string; label: string }[] | null): SelectOption[] =>
    (rows ?? []).map((r) => ({ value: r.code, label: r.label }));

  return ok({
    categories: toOptions(categories.data),
    platforms: toOptions(platforms.data),
    sources: toOptions(sources.data),
    technologies: toOptions(technologies.data),
    partners: (partners.data ?? []).map((p) => ({ value: p.id, label: p.name })),
    maturity_levels: (maturityLevels.data ?? []).map((m) => ({
      value: m.code,
      label: m.label,
      description: m.description?.trim() || null,
    })),
  });
}

/**
 * Üründe "Yayında" olgunluk seviyesini açan bağlantı var mı (AC-1.4.1-02): `live_demo`, `app_store`
 * ya da `play_store` türünde bir `product_links` satırı. `check_status` aranmaz (şema belgesi v1).
 * Oturumla çalışır (RLS); yetki kontrolü çağıranda yapılır. Okuma hatası `fail` döner: kural
 * belirsizken "Yayında" kabul edilmez.
 */
export async function hasLiveEligibleLink(productId: string): Promise<Result<boolean>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("product_links")
    .select("product_id")
    .eq("product_id", productId)
    .in("link_type", [...LIVE_ELIGIBLE_LINK_TYPES])
    .limit(1);
  if (error) {
    console.error("[product-submission] hasLiveEligibleLink:", error.message);
    return fail("Ürün bağlantıları şu an okunamadı.");
  }
  return ok(data.length > 0);
}

const EDIT_COLUMNS =
  "id, name, summary, description, category, platform, source, slug, partner_id, maturity, support_email, status, rejection_reason, rejected_fields, updated_at" as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ProductForEdit = Pick<
  Tables<{ schema: "marketplace" }, "products">,
  | "id"
  | "name"
  | "summary"
  | "description"
  | "category"
  | "platform"
  | "source"
  | "slug"
  | "partner_id"
  | "maturity"
  | "support_email"
  | "rejection_reason"
  | "rejected_fields"
  | "updated_at"
> & { status: ProductStatus };

export type ProductEditLookup = { kind: "found"; product: ProductForEdit } | { kind: "not_found" };

/**
 * Düzenleme ekranı için ürün (US-1.1.2). Silinmiş ya da bulunamayan ürün `not_found`.
 * Yetki kontrolü çağıran sayfada `requireProductMember` ile yapılır; bu sorgu oturumla çalışır (RLS).
 */
export async function getProductForEdit(id: string): Promise<Result<ProductEditLookup>> {
  if (!UUID.test(id)) return ok({ kind: "not_found" }); // geçersiz id Postgres hatası üretmesin
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("products")
    .select(EDIT_COLUMNS)
    .eq("id", id)
    .eq("is_deleted", false)
    .maybeSingle();
  if (error) {
    console.error("[product-submission] getProductForEdit:", error.message);
    return fail("Ürün şu an yüklenemiyor.");
  }
  // status: check kısıtlı kolon, üretilen tipte string (listMyProducts'taki not).
  return ok(
    data
      ? { kind: "found", product: { ...data, status: data.status as ProductStatus } }
      : { kind: "not_found" },
  );
}

/**
 * Ürünün teknoloji etiketi kodları (US-1.1.2 · AC-1.1.2-01): düzenleme formu dolu açılsın diye.
 * Oturumla çalışır (RLS); yetki kontrolü çağıranda yapılır.
 */
export async function getProductTechnologies(productId: string): Promise<Result<string[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("product_technologies")
    .select("technology_code")
    .eq("product_id", productId);
  if (error) {
    console.error("[product-submission] getProductTechnologies:", error.message);
    return fail("Ürün teknolojileri şu an okunamadı.");
  }
  return ok(data.map((row) => row.technology_code));
}

/**
 * Oturumdaki kullanıcı bu ürünün Ürün Sahibi mi? YALNIZCA ARAYÜZ KOLAYLIĞI (US-1.1.4 · "Sil"
 * düğmesinin görünürlüğü): yetki kararı değildir. Silme yetkisi `deleteDraftProduct` içinde
 * `requireProductOwner` ile ve veritabanı fonksiyonunda sunucuda denetlenir.
 * Üye kendi ürününün product_members satırlarını RLS ile okur.
 */
export async function getIsOwner(productId: string, userId: string): Promise<Result<boolean>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("product_members")
    .select("is_owner")
    .eq("product_id", productId)
    .eq("user_id", userId)
    .limit(1);
  if (error) {
    console.error("[product-submission] getIsOwner:", error.message);
    return fail("Ürün ekibi bilgisi şu an okunamadı.");
  }
  return ok(data[0]?.is_owner === true);
}
