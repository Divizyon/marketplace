import "server-only";
import { get_selection_viewer, to_viewer_view } from "./queries";

/**
 * Canlı durum yanıtının önbellek kuralı (tek yer). Başarılı 200 ve 304 yanıtları CDN'de 2 sn + 2 sn
 * `stale-while-revalidate` saklanır; değişiklik yoksa sürüm (ETag) eşleşir ve gövdesiz 304 döner.
 */
export const LIVE_STATE_CACHE_CONTROL = "public, s-maxage=2, stale-while-revalidate=2";

/** Hata yanıtları CDN'de saklanmaz. */
export const LIVE_STATE_ERROR_CACHE_CONTROL = "no-store";

/**
 * İzleyici yoklamasının yanıtı. Gövde `{ kind }` taşır: `found` ise görünüm de gelir; seçki
 * izlenirken kapanırsa ya da yoksa istemci ilgili ekrana geçer. Sürüm aynıysa kapak imzalanmaz.
 */
export async function live_state_response(
  selection_id: string,
  if_none_match: string | null,
): Promise<Response> {
  const result = await get_selection_viewer(selection_id);
  if (!result.ok) {
    return Response.json(
      { error: result.error },
      { status: 503, headers: { "Cache-Control": LIVE_STATE_ERROR_CACHE_CONTROL } },
    );
  }

  const headers: Record<string, string> = { "Cache-Control": LIVE_STATE_CACHE_CONTROL };
  if (result.data.kind !== "found") return Response.json({ kind: result.data.kind }, { headers });
  const viewer = result.data.viewer;
  if (if_none_match === viewer.version) {
    return new Response(null, { status: 304, headers: { ...headers, ETag: viewer.version } });
  }
  return Response.json(
    { kind: "found", view: await to_viewer_view(viewer) },
    { headers: { ...headers, ETag: viewer.version } },
  );
}
