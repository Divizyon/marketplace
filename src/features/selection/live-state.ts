import "server-only";
import { get_selection_viewer, to_viewer_view } from "./queries";

/**
 * Canlı durum yanıtının önbellek kuralı (tek yer). CDN önbelleği yok (s-maxage kullanılmaz): her
 * yoklama sunucuya gelir; değişiklik yoksa sürüm (ETag) eşleşir ve gövdesiz 304 döner.
 */
export const LIVE_STATE_CACHE_CONTROL = "no-cache";

/**
 * İzleyici yoklamasının yanıtı. Gövde `{ kind }` taşır: `found` ise görünüm de gelir; seçki
 * izlenirken kapanırsa ya da yoksa istemci ilgili ekrana geçer. Sürüm aynıysa kapak imzalanmaz.
 */
export async function live_state_response(
  selection_id: string,
  if_none_match: string | null,
): Promise<Response> {
  const headers: Record<string, string> = { "Cache-Control": LIVE_STATE_CACHE_CONTROL };
  const result = await get_selection_viewer(selection_id);
  if (!result.ok) return Response.json({ error: result.error }, { status: 503, headers });

  const viewer = result.data;
  if (!viewer) return Response.json({ kind: "not_found" }, { headers });
  if (viewer.availability === "closed") return Response.json({ kind: "unavailable" }, { headers });
  if (if_none_match === viewer.version) {
    return new Response(null, { status: 304, headers: { ...headers, ETag: viewer.version } });
  }
  return Response.json(
    { kind: "found", view: await to_viewer_view(viewer) },
    { headers: { ...headers, ETag: viewer.version } },
  );
}
