import { isProgramTeam, PROGRAM_TEAM_REQUIRED } from "@/lib/auth/permissions";
import { csv_disposition, get_access_stats, to_csv } from "@/features/selection/stats";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Erişim istatistikleri CSV indirmesi (US-4.3.3). Dosya indirmesi server action ile yapılamadığı için
 * route handler; ince kalır, işi features/selection/stats.ts yapar.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isProgramTeam())) {
    return new Response(PROGRAM_TEAM_REQUIRED, { status: 403, headers: NO_STORE });
  }
  const { id } = await params;
  const result = await get_access_stats(id);
  if (!result.ok) return new Response(result.error, { status: 503, headers: NO_STORE });
  if (!result.data) return new Response("Seçki bulunamadı", { status: 404, headers: NO_STORE });
  return new Response(to_csv(result.data.rows), {
    headers: {
      ...NO_STORE,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": csv_disposition(result.data.title),
    },
  });
}
