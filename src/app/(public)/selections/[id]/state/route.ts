import { live_state_response } from "@/features/selection/live-state";

/** İzleyici sayfasının 2 sn'lik yoklaması (US-4.3.2-02). İş `features/selection/live-state.ts`'te. */
export async function GET(request: Request, ctx: RouteContext<"/selections/[id]/state">) {
  const { id } = await ctx.params;
  return live_state_response(id, request.headers.get("If-None-Match"));
}
