import "server-only";

/**
 * API 500 hatası Slack bildirimi (AC-5.1.4 · ADR v8 §4.8). Webhook adresi yalnızca ortam
 * değişkenindedir (`PROGRAM_API_SLACK_WEBHOOK_URL`; dev ve demo için ayrı). Boşsa bildirim
 * atlanır. Gönderilemezse hata kaydedilir; API yanıtı etkilenmez.
 * Kayda adres ve kişisel veri yazılmaz.
 */

export const SLACK_TIMEOUT_MS = 5_000;

export async function notify_server_error(
  endpoint: string,
  webhook_url: string | undefined,
  send: typeof fetch = fetch,
): Promise<"sent" | "skipped" | "failed"> {
  if (!webhook_url) {
    console.warn("[program-api] error_notification_skipped:", endpoint);
    return "skipped";
  }
  try {
    const response = await send(webhook_url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: `Program İzleme API'sinde sunucu hatası (500): ${endpoint}` }),
      signal: AbortSignal.timeout(SLACK_TIMEOUT_MS),
    });
    if (response.ok) return "sent";
    console.error("[program-api] error_notification_failed:", endpoint, response.status);
    return "failed";
  } catch (error) {
    // Yalnızca hata adı: mesaj webhook adresini içerebilir.
    console.error("[program-api] error_notification_failed:", endpoint, (error as Error)?.name);
    return "failed";
  }
}
