import { profile_share_card_response } from "@/features/participant-profile/share-card";

/**
 * Profil paylaşım kartı, 1200×630 (T-111 · AC-7.1.1-05). Adres sürümlüdür (PO kararı 17 Ara): güncel
 * olmayan sürüm, kapalı ya da pasif profil 404. Kural ve çizim: features/participant-profile/share-card.tsx
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ user_id: string; version: string }> },
) {
  const { user_id, version } = await params;
  return profile_share_card_response(user_id, version);
}
