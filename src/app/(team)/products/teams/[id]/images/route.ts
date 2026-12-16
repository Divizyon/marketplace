import { upload_team_image } from "@/features/team-identity/upload";

/** Ekip logosu ve kapağı yükleme (T-119 · docs/kararlar.md · B-14). İnce route handler. */
export async function POST(request: Request, ctx: RouteContext<"/products/teams/[id]/images">) {
  const { id } = await ctx.params;
  const { status, body } = await upload_team_image(id, request);
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
