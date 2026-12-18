import { upload_collection_cover } from "@/features/collection/cover-upload";

/** Koleksiyon kapağı yükleme (AC-8.1.1-01 · docs/kararlar.md · B-14). İnce route handler. */
export async function POST(request: Request, ctx: RouteContext<"/review/collections/[id]/cover">) {
  const { id } = await ctx.params;
  const { status, body } = await upload_collection_cover(id, request);
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
