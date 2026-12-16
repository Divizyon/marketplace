import {
  PROFILE_SHARE_CARD_SIZE,
  profile_share_card_response,
} from "@/features/participant-profile/share-card";

/** Profil paylaşım kartı, 1200×630 (T-111 · AC-7.1.1-04). Çizim: features/participant-profile/share-card.tsx */
export const alt = "Katılımcı profili paylaşım kartı";
export const size = PROFILE_SHARE_CARD_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ user_id: string }> }) {
  const { user_id } = await params;
  return profile_share_card_response(user_id);
}
