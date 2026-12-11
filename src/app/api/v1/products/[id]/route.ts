import { get_product } from "@/features/program-api/endpoints";

/** Program İzleme tek ürün (docs/program-izleme-veri-sozlesmesi.md). Yalnızca GET. */
export async function GET(request: Request, ctx: RouteContext<"/api/v1/products/[id]">) {
  const { id } = await ctx.params;
  return get_product(request, id);
}
