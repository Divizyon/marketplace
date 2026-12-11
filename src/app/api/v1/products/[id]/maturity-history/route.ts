import { get_maturity_history } from "@/features/program-api/endpoints";

/** Program İzleme olgunluk geçmişi (docs/program-izleme-veri-sozlesmesi.md). Yalnızca GET. */
export async function GET(
  request: Request,
  ctx: RouteContext<"/api/v1/products/[id]/maturity-history">,
) {
  const { id } = await ctx.params;
  return get_maturity_history(request, id);
}
