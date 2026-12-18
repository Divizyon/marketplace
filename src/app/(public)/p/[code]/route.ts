import { participantProfilePath } from "@/features/participant-profile/paths";
import { resolveProfileShortCode } from "@/features/participant-profile/share-kit/short-link";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Profil kısa bağlantısı (`/p/<kod>`, T-116 · AC-7.2.4-03, PO kararı 16 Ara).
 * Profil açıksa ve kullanıcı etkinse `/participants/<user_id>` adresine 307 ile yönlendirir;
 * profil kapalı, pasif veya kod geçersizse 404 döner. Yönlendirme önbelleğe alınmaz (`no-store`) ki
 * profil kapandığında bağlantı anında 404 versin.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params;
  const result = await resolveProfileShortCode(code);
  if (!result.ok) {
    return new Response(null, { status: 503, headers: NO_STORE });
  }
  if (!result.data) {
    return new Response(null, { status: 404, headers: NO_STORE });
  }
  return new Response(null, {
    status: 307,
    headers: {
      ...NO_STORE,
      Location: participantProfilePath(result.data),
    },
  });
}
