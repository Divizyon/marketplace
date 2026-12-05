import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ProductStatus } from "@/shared/product-status";
import { fail, ok, type Result } from "@/shared/result";
import { isLinkType, toLinkCheckStatus } from "./links-schemas";
import type { LinkTypeOption, ProductLink, ProductLinksForEdit } from "./links-types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ProductLinksLookup =
  { kind: "found"; status: ProductStatus; data: ProductLinksForEdit } | { kind: "not_found" };

/**
 * Bağlantı ekranının verisi (US-1.2.2): ürünün durumu, sürümü, videosu ve bağlantıları.
 * Silinmiş ya da bulunamayan ürün `not_found`. Yetki kontrolü çağıran sayfada / action'da
 * `requireProductMember` ile yapılır; sorgular oturumla çalışır (RLS).
 */
export async function getProductLinksForEdit(id: string): Promise<Result<ProductLinksLookup>> {
  if (!UUID.test(id)) return ok({ kind: "not_found" }); // geçersiz id Postgres hatası üretmesin
  const supabase = await createClient();
  const db = supabase.schema("marketplace");

  const product = await db
    .from("products")
    .select("id, status, updated_at, video_url")
    .eq("id", id)
    .eq("is_deleted", false)
    .maybeSingle();
  if (product.error) {
    console.error("[product-submission] getProductLinksForEdit:", product.error.message);
    return fail("Bağlantılar şu an yüklenemiyor.");
  }
  if (!product.data) return ok({ kind: "not_found" });

  const links = await listProductLinks(id);
  if (!links.ok) return links;

  const { status, ...rest } = product.data;
  return ok({
    kind: "found",
    // status: check kısıtlı kolon, üretilen tipte string (B-16).
    status: status as ProductStatus,
    data: { product: rest, links: links.data },
  });
}

/** Ürünün kayıtlı bağlantıları, tür sırasına göre. Bilinmeyen tür kodları atlanır. */
export async function listProductLinks(productId: string): Promise<Result<ProductLink[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("product_links")
    .select("link_type, title, url, check_status, checked_at")
    .eq("product_id", productId);
  if (error) {
    console.error("[product-submission] listProductLinks:", error.message);
    return fail("Bağlantılar şu an yüklenemiyor.");
  }
  return ok(
    data.flatMap((row) =>
      isLinkType(row.link_type)
        ? [
            {
              link_type: row.link_type,
              title: row.title,
              url: row.url,
              check_status: toLinkCheckStatus(row.check_status),
              checked_at: row.checked_at,
            },
          ]
        : [],
    ),
  );
}

/**
 * Bağlantı türü seçenekleri: kodlar ve Türkçe etiketler `marketplace.link_types` tablosundan,
 * `position` sırasıyla. Alan sözlüğünde olmayan kodlar atlanır (kontrol kuralları türe bağlıdır).
 */
export async function listLinkTypeOptions(): Promise<Result<LinkTypeOption[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("link_types")
    .select("code, label")
    .order("position");
  if (error) {
    console.error("[product-submission] listLinkTypeOptions:", error.message);
    return fail("Bağlantı türleri şu an yüklenemiyor.");
  }
  return ok(
    data.flatMap((row) => (isLinkType(row.code) ? [{ value: row.code, label: row.label }] : [])),
  );
}
