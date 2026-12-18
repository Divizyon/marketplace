import { profileCardResponse } from "@/features/participant-profile/share-kit/card-image";

/**
 * İndirilebilir profil paylaşım kartı ve QR (T-116 · AC-7.2.4-01..03).
 * `?size=square` (1080×1080) veya `?size=landscape` (1200×630, varsayılan).
 * Kapalı ya da pasif profilde 404 döner (`Cache-Control: no-store`).
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ user_id: string }> },
) {
  const { user_id } = await params;
  const size = new URL(request.url).searchParams.get("size");
  return profileCardResponse(user_id, size, request.url);
}
