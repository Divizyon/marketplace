import { follow_embed_product } from "@/features/collection/embed";

/**
 * Gömmedeki ürün kartı: açılış sayılır ve ürün sayfasına yönlendirilir. Önbelleğe alınmaz ki her
 * açılış sayılsın. İş `features/collection/embed.ts`'te.
 */
export async function GET(
  _: Request,
  ctx: RouteContext<"/embed/collections/[slug]/go/[product_id]">,
) {
  const { slug, product_id } = await ctx.params;
  return new Response(null, {
    status: 307,
    headers: {
      Location: await follow_embed_product(slug, product_id),
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
