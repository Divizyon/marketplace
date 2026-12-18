import { isProgramTeam, PROGRAM_TEAM_REQUIRED } from "@/lib/auth/permissions";
import { get_collection } from "@/features/collection/queries";
import {
  csv_disposition,
  parse_stats_range,
  STATS_RANGE_PARAM,
  to_csv,
} from "@/features/collection/stats";
import { get_collection_stats } from "@/features/collection/stats-queries";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Koleksiyon istatistiklerinin CSV indirmesi (T-132 · AC-8.2.4-03), ekrandaki aralıkla (`?range=`).
 * Dosya indirmesi server action ile yapılamadığı için route handler; işi features/collection yapar.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isProgramTeam())) {
    return new Response(PROGRAM_TEAM_REQUIRED, { status: 403, headers: NO_STORE });
  }
  const { id } = await params;
  const range = parse_stats_range(new URL(request.url).searchParams.get(STATS_RANGE_PARAM));
  const [collection, stats] = await Promise.all([
    get_collection(id),
    get_collection_stats(id, range),
  ]);
  if (!collection.ok) return new Response(collection.error, { status: 503, headers: NO_STORE });
  if (!stats.ok) return new Response(stats.error, { status: 503, headers: NO_STORE });
  if (!collection.data || !stats.data) {
    return new Response("Koleksiyon bulunamadı", { status: 404, headers: NO_STORE });
  }
  const { slug, title } = collection.data;
  return new Response(to_csv(stats.data, range), {
    headers: {
      ...NO_STORE,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": csv_disposition(slug, title, range),
    },
  });
}
