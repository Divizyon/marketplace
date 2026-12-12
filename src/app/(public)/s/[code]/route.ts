import { follow_short_link } from "@/features/selection/short-link";

/**
 * Kısa bağlantı ve QR (US-4.3.1-02): `/s/<kod>` çözülür, erişim sayılır ve yönlendirilir. Sayım
 * yalnızca burada yapılır; yönlendirme önbelleğe alınmaz ki her açılış sayılsın. İş
 * `features/selection/short-link.ts`'te.
 */
export async function GET(request: Request, ctx: RouteContext<"/s/[code]">) {
  const { code } = await ctx.params;
  const via = new URL(request.url).searchParams.get("via");
  const location = await follow_short_link(code, via);
  return new Response(null, {
    status: 307,
    headers: { Location: location, "Cache-Control": "no-store" },
  });
}
