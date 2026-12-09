import "server-only";
import { getPublicCoverImage, getPublicProductBySlug } from "./queries";

/**
 * Paylaşım önizlemesi kapağı (AC-3.1.1-03, Tech Lead onayı 9 Ara): `og:image` adresi sabittir
 * (`/showcase/<slug>/opengraph-image`) ve her istekte vitrin sözleşmesi yeniden kontrol edilir:
 *  - ürün detay sayfasıyla aynı kural (`getPublicProductBySlug` → `toLookup`): yalnızca Yayında ve
 *    Arşivlendi; diğer her durum ve silinmiş ürün 404
 *  - kapak `public_product_images`'tan; imzalı Storage adresi dışarı verilmez, görselin kendisi döner
 * `no-store`: uygulama ve CDN saklamaz, ürün yayından kalkınca bir sonraki istek 404 alır.
 */
const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function coverImageResponse(slug: string): Promise<Response> {
  const product = await getPublicProductBySlug(slug);
  if (!product.ok) return new Response(null, { status: 503, headers: NO_STORE });
  if (product.data.kind !== "found") return new Response(null, { status: 404, headers: NO_STORE });

  const cover = await getPublicCoverImage(product.data.productId);
  if (!cover.ok) return new Response(null, { status: 503, headers: NO_STORE });
  if (!cover.data) return new Response(null, { status: 404, headers: NO_STORE });

  return new Response(cover.data.body, {
    headers: { "Content-Type": cover.data.contentType, ...NO_STORE },
  });
}
