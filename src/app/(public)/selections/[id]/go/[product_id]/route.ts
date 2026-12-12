import { follow_selection_product } from "@/features/selection/short-link";

/**
 * Seçki sayfasındaki "Ürün sayfasına git" (AC-4.3.3-01): seçki sayfası kanalı sayılır ve vitrindeki
 * ürün sayfasına yönlendirilir. Yalnızca GET; önbelleğe alınmaz ki her açılış sayılsın. İş
 * `features/selection/short-link.ts`'te.
 */
export async function GET(_: Request, ctx: RouteContext<"/selections/[id]/go/[product_id]">) {
  const { id, product_id } = await ctx.params;
  const location = await follow_selection_product(id, product_id);
  return new Response(null, {
    status: 307,
    headers: { Location: location, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
