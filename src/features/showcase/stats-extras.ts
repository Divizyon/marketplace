import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { PUBLIC_CACHE_LIFE, SHOWCASE_TAGS } from "@/shared/cache/tags";
import { publicEngagementDb } from "./engagement-db";

const ROW_LIMIT = 5000;

/** İstatistikler'in katalogda olmayan sayıları (T-163, divizyon-veri #339). */
export type StatsExtras = {
  /** Yayında ürün çıkaran kişi sayıları; okunamazsa `null` (kart çizilmez). */
  people: { participants: number; mentors: number } | null;
  /** Ürün kimliği → son 30 günde kaydedilme sayısı; okunamazsa boş. */
  saves: Map<string, number>;
  /** Ürün kimliği → son 30 günde eklendiği koleksiyon sayısı; okunamazsa boş. */
  collectionAdds: Map<string, number>;
};

/** Okuma hatası sayfayı düşürmez: yalnız ilgili kart ya da liste boş kalır. */
export async function loadStatsExtras(): Promise<StatsExtras> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.products, SHOWCASE_TAGS.collections);

  const db = await publicEngagementDb();
  const [people, saves, adds] = await Promise.all([
    db.from("public_showcase_people").select("participants, mentors").maybeSingle(),
    db.from("public_product_saves_30d").select("product_id, saves_30d").limit(ROW_LIMIT),
    db
      .from("public_product_collection_adds_30d")
      .select("product_id, collection_adds_30d")
      .limit(ROW_LIMIT),
  ]);
  if (people.error) console.error("[showcase] loadStatsExtras kişi:", people.error.message);
  if (saves.error) console.error("[showcase] loadStatsExtras kaydetme:", saves.error.message);
  if (adds.error) console.error("[showcase] loadStatsExtras koleksiyon:", adds.error.message);

  return {
    people: people.data
      ? {
          participants: Number(people.data.participants ?? 0),
          mentors: Number(people.data.mentors ?? 0),
        }
      : null,
    saves: new Map(
      (saves.data ?? []).flatMap((r) =>
        r.product_id ? [[r.product_id, Number(r.saves_30d ?? 0)] as const] : [],
      ),
    ),
    collectionAdds: new Map(
      (adds.data ?? []).flatMap((r) =>
        r.product_id ? [[r.product_id, Number(r.collection_adds_30d ?? 0)] as const] : [],
      ),
    ),
  };
}
