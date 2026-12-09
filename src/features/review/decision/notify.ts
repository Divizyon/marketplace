import "server-only";

export type DecisionEvent = {
  kind: "published" | "revision_approved" | "rejected" | "revision_rejected";
  product_id: string;
  revision_id?: string;
};

/**
 * Karar bildirimi: durum geçişi veritabanına yazıldıktan sonra çağrılır; hatası geçişi geri almaz.
 * TODO: Ürün ekibine giden bildirimin kanalı belli değil (AGENTS.md · Açık konular) — bildirim
 * entegrasyonu bekliyor. Kanal kararlaşınca gönderim burada yapılır.
 */
export async function notify_decision(event: DecisionEvent): Promise<void> {
  console.info("[review] bildirim entegrasyonu bekliyor:", event.kind, event.product_id);
}
