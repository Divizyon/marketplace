import { SHARE_CARD_SIZE, share_card_response } from "@/features/collection/share-card";

/** Koleksiyon paylaşım kartı, 1200×630 (US-8.2.3). Kural ve çizim: features/collection/share-card.tsx */
export const alt = "Koleksiyon paylaşım kartı";
export const size = SHARE_CARD_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return share_card_response(slug);
}
