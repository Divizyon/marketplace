import { embed_response } from "@/features/collection/embed";

/**
 * Koleksiyon gömmesi (US-8.2.3). Başka sitelerin çerçevesinde menüsüz ve betiksiz açıldığı için
 * sayfa değil route handler'dır. İş `features/collection/embed.ts`'te.
 */
export async function GET(request: Request, ctx: RouteContext<"/embed/collections/[slug]">) {
  const { slug } = await ctx.params;
  return embed_response(slug, new URL(request.url).searchParams.get("theme"));
}
