import { cache } from "react";
import { read_work_products } from "@/features/product-submission/queries";
import { summarize_work } from "@/features/product-submission/work-summary";
import { read_waiting_queue } from "@/features/review/queue-queries";
import { summarize_queue } from "@/features/review/queue-summary";
import { session_user } from "./session";

/**
 * Oturumdaki kişinin işi: Program Ekibi'nde inceleme kuyruğu, katılımcıda ürünleri; ziyaretçide
 * `null` (sorgu yapılmaz). Karşılama kartı, Hesap sekmesindeki nokta ve etiket aynı istekte bu tek
 * sonucu paylaşır (`cache`). Görsel imzalanmaz. Oturum okuduğu için <Suspense> içinde kullanılır.
 */
export const viewer_work = cache(async () => {
  const user = await session_user();
  if (!user) return null;
  const queue = await read_waiting_queue();
  if (queue) return { kind: "program" as const, user, queue };
  return { kind: "team" as const, user, products: await read_work_products(user.id) };
});

export type ViewerWork = NonNullable<Awaited<ReturnType<typeof viewer_work>>>;

/** İşin özeti; veri okunamadıysa `null`. `can_create` yalnız ürünsüz katılımcının kartını değiştirir. */
export function summarize_viewer_work(work: ViewerWork, can_create: boolean) {
  if (work.kind === "program") {
    return work.queue.ok ? summarize_queue(work.queue.data, new Date()) : null;
  }
  return work.products.ok ? summarize_work(work.products.data, can_create) : null;
}
