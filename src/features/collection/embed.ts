import "server-only";
import { createClient } from "@/lib/supabase/server";
import { EMBED_PRODUCT_LIMIT, read_embed_theme } from "./embed-code";
import { EMBED_CLOSED_TITLE, EMBED_FAILED_TITLE, embed_notice, embed_page } from "./embed-page";
import { PUBLIC_COLLECTION_PATH } from "./paths";
import { is_uuid } from "./schemas";
import { get_shared_collection, list_shared_products } from "./shared-collection";

/**
 * Gömme (T-131 · US-8.2.3). Koleksiyonun durumu ve gömme izni her istekte yeniden okunur; yanıt
 * saklanmaz, kapanan ya da izni kaldırılan koleksiyon bir sonraki açılışta bilgilendirme gösterir.
 *
 * `frame-ancestors *` yalnızca bu yanıtta vardır: sayfada oturum, form ve betik bulunmadığı için
 * başka sitede çerçevelenmesi tıklama tuzağı riski taşımaz. Yanıt çerez yazmaz.
 */
const HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors *",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
} as const;

const html = (body: string, status: number) => new Response(body, { status, headers: HEADERS });

export async function embed_response(slug: string, raw_theme: string | null): Promise<Response> {
  const theme = read_embed_theme(raw_theme);
  const collection = await get_shared_collection(slug);
  if (!collection.ok) return html(embed_notice(EMBED_FAILED_TITLE, theme), 503);
  // Kapalı, izinsiz ve bilinmeyen koleksiyon ayırt edilmez.
  if (!collection.data?.allow_embed) return html(embed_notice(EMBED_CLOSED_TITLE, theme), 404);

  const [contents] = await Promise.all([
    list_shared_products(collection.data.id, EMBED_PRODUCT_LIMIT, { published_only: true }),
    record_embed_access(collection.data.id),
  ]);
  if (!contents.ok) return html(embed_notice(EMBED_FAILED_TITLE, theme), 503);
  return html(embed_page(collection.data, contents.data, theme), 200);
}

/**
 * Gömmedeki karttan gidilecek adres. Ürün açılışı yalnızca gömme açıkken ve ürün koleksiyondayken
 * sayılır (RPC denetler). Ürün vitrinde değilse koleksiyon sayfasına gidilir.
 */
export async function follow_embed_product(slug: string, product_id: string): Promise<string> {
  const fallback = PUBLIC_COLLECTION_PATH(slug);
  if (!is_uuid(product_id)) return fallback;
  const supabase = await createClient();
  const [{ data: product }, collection] = await Promise.all([
    supabase
      .schema("marketplace")
      .from("public_products")
      .select("slug")
      .eq("id", product_id)
      .maybeSingle(),
    get_shared_collection(slug),
  ]);
  if (!product?.slug) return fallback;
  if (collection.ok && collection.data?.allow_embed) {
    await record_embed_access(collection.data.id, product_id);
  }
  return `/showcase/${encodeURIComponent(product.slug)}`;
}

/** Anonim günlük sayaç (T-124). Sayım hatası sayfayı engellemez, yalnızca kaydedilir. */
async function record_embed_access(collection_id: string, product_id?: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.schema("marketplace").rpc("record_collection_access", {
    p_collection_id: collection_id,
    p_channel: "embed",
    ...(product_id ? { p_product_id: product_id } : {}),
  });
  if (error) console.error("[collection] gömme sayılamadı:", error.code, error.message);
}
