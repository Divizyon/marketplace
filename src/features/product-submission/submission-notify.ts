import "server-only";

/**
 * Program Ekibi'ne "incelemeye gönderildi" Slack bildirimi (T-014 · AC-1.5.2-03). Kurallar
 * (AGENTS.md · Mimari ve güvenlik, DevOps, 7 Ara):
 *  - durum geçişi veritabanına yazıldıktan SONRA çağrılır; hata geçişi geri almaz, yalnızca kaydedilir
 *  - webhook adresi yalnızca ortam değişkenindedir (`SLACK_REVIEW_WEBHOOK_URL`, sunucuda okunur);
 *    boşsa bildirim atlanır ve uyarı yazılır (CI ve yerelde webhook yoktur)
 *  - kısa zaman aşımı: Slack yavaşlasa da istek uzamaz
 *  - kayda adres ve kişisel veri yazılmaz: olay adı, ürün id'si, HTTP durumu ya da hata mesajı
 *
 * Çağıran, yanıtı bekletmemek için `after()` (next/server) içinde çağırır.
 * TODO(T-014): `SLACK_REVIEW_WEBHOOK_URL`'nin isteğe bağlı okunması lib/env.ts'te Tech Lead
 * onayıyla eklenecek; submit_product gelince submitProduct'a bağlanır.
 */

export const SLACK_NOTIFY_TIMEOUT_MS = 5_000;

export type SubmissionNotice = { productId: string; productName: string };

export type NotifyResult = "sent" | "skipped" | "failed";

/** Slack metin biçiminde özel karakterler kaçırılır (ürün adı bağlantı ya da etiket üretmesin). */
export function escapeSlackText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function buildSubmissionMessage({ productName }: SubmissionNotice): { text: string } {
  return { text: `İncelemeye yeni ürün gönderildi: ${escapeSlackText(productName)}` };
}

export async function notifyReviewSubmission(
  notice: SubmissionNotice,
  webhookUrl: string | undefined,
  send: typeof fetch = fetch,
): Promise<NotifyResult> {
  if (!webhookUrl) {
    console.warn("[product-submission] submission_notification_skipped:", notice.productId);
    return "skipped";
  }
  try {
    const response = await send(webhookUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(buildSubmissionMessage(notice)),
      signal: AbortSignal.timeout(SLACK_NOTIFY_TIMEOUT_MS),
    });
    if (response.ok) return "sent";
    console.error(
      "[product-submission] submission_notification_failed:",
      notice.productId,
      response.status,
    );
    return "failed";
  } catch (error) {
    console.error(
      "[product-submission] submission_notification_failed:",
      notice.productId,
      // Yalnızca hata adı (TimeoutError, TypeError…): mesaj adresi içerebilir. DOMException her
      // ortamda Error örneği değildir; ad bu yüzden doğrudan okunur.
      error && typeof error === "object" && "name" in error
        ? String(error.name)
        : "bilinmeyen hata",
    );
    return "failed";
  }
}
