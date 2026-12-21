import "server-only";
import { engagementDb, publicEngagementDb } from "./engagement-db";

/** Ürün sayfasındaki beğeni durumu. `likes: null`: sayı okunamadı, bilgi şeridinde hücre çizilmez. */
export type LikeState = { likes: number | null; liked: boolean };

/**
 * Yayındaki ürünün beğeni sayısı (herkese açık `public_product_likes`; beğenisi olmayan ürün satır
 * döndürmez, 0 sayılır) ve girişliyse kişinin beğenip beğenmediği (`product_likes` yalnız kendi
 * satırını döndürür). Okuma hatası sayfayı düşürmez (T-152).
 */
export async function getLikeState(productId: string, signedIn: boolean): Promise<LikeState> {
  const db = await engagementDb();
  const [count, own] = await Promise.all([
    db.from("public_product_likes").select("likes").eq("product_id", productId).maybeSingle(),
    signedIn
      ? db.from("product_likes").select("product_id").eq("product_id", productId).maybeSingle()
      : null,
  ]);
  if (count.error) console.error("[showcase] getLikeState sayı:", count.error.message);
  if (own?.error) console.error("[showcase] getLikeState kendi:", own.error.message);
  return {
    likes: count.error ? null : Number(count.data?.likes ?? 0),
    liked: Boolean(own && !own.error && own.data),
  };
}

/** "En çok beğenilenler" için ürün başına beğeni sayısı; okunamazsa boş harita (liste boş kalır). */
export async function listLikeCounts(limit: number): Promise<Map<string, number>> {
  const db = await publicEngagementDb();
  const { data, error } = await db
    .from("public_product_likes")
    .select("product_id, likes")
    .limit(limit);
  const counts = new Map<string, number>();
  if (error) {
    console.error("[showcase] listLikeCounts:", error.message);
    return counts;
  }
  for (const row of data ?? []) {
    if (row.product_id) counts.set(row.product_id, Number(row.likes ?? 0));
  }
  return counts;
}
