import "server-only";
import { create_email_sender, mask_email, type EmailSender } from "@/shared/email/email";
import { get_email_config, type EmailConfig } from "@/shared/email/email-config";
import { build_submission_email } from "./submission-email";

/**
 * Program Ekibi'ne "incelemeye gönderildi" e-posta bildirimi (T-014 · AC-1.5.2-03). Kanal e-posta,
 * Slack kaldırıldı (12 Ara); gönderici `shared/email` (Resend; production dışında izin listesi).
 *
 *  - durum geçişi veritabanına yazıldıktan SONRA çağrılır; hiçbir durumda fırlatmaz: bildirim
 *    hatası geçişi geri almaz, yalnızca kaydedilir (AGENTS.md · Mimari ve güvenlik)
 *  - alıcı Program Ekibi'nin grup adresidir (`REVIEW_NOTIFY_EMAIL`, sunucuda okunur); boşsa
 *    bildirim atlanır ve uyarı yazılır (CI ve yerelde adres yoktur)
 *  - kayda adres açık yazılmaz: olay adı, ürün id'si ve maskeli adres
 *
 * Çağıran, yanıtı bekletmemek için `after()` (next/server) içinde çağırır.
 */
export type SubmissionEvent = { product_id: string; product_name: string | null | undefined };

export type SubmissionNotifyDependencies = {
  config?: EmailConfig;
  sender?: EmailSender;
};

const LOG_PREFIX = "[product-submission] submission_notify";

export async function notify_review_submission(
  event: SubmissionEvent,
  deps: SubmissionNotifyDependencies = {},
): Promise<void> {
  try {
    const config = deps.config ?? get_email_config();
    const to = config.review_notify_email;
    if (!to) {
      console.warn(`${LOG_PREFIX}_skipped:`, event.product_id);
      return;
    }

    const sender = deps.sender ?? create_email_sender(config);
    const content = build_submission_email({
      product_id: event.product_id,
      product_name: event.product_name,
      app_url: config.app_url,
    });

    const result = await sender.send({ to, subject: content.subject, text: content.text });
    if (result.status === "failed") {
      console.error(`${LOG_PREFIX}_send_failed:`, event.product_id, mask_email(to));
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "bilinmeyen hata";
    console.error(`${LOG_PREFIX}_failed:`, event.product_id, message);
  }
}
