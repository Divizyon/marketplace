import "server-only";
import { publicEngagementDb } from "./engagement-db";

/**
 * "En çok yorum alanlar" için ürün başına yayındaki yorum sayısı; okunamazsa boş harita (liste boş
 * kalır). shortcut: görünümden satır satır okunup uygulamada sayılır; yorum sayısı API'nin satır
 * sınırını geçerse sayım bir veritabanı görünümüne taşınmalı.
 */
export async function listCommentCounts(limit: number): Promise<Map<string, number>> {
  const db = await publicEngagementDb();
  const { data, error } = await db
    .from("public_product_comments")
    .select("product_id")
    .limit(limit);
  const counts = new Map<string, number>();
  if (error) {
    console.error("[showcase] listCommentCounts:", error.message);
    return counts;
  }
  for (const { product_id } of data ?? []) {
    if (product_id) counts.set(product_id, (counts.get(product_id) ?? 0) + 1);
  }
  return counts;
}
