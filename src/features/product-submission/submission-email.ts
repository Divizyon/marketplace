import "server-only";
import type { EmailMessage } from "@/shared/email/email";

/**
 * Program Ekibi'ne giden "incelemeye gönderildi" e-postası (T-014 · AC-1.5.2-03). Kanal e-posta
 * (Slack kaldırıldı, 12 Ara); gönderim `submission-notify.ts`'tedir. Düz metindir, alıcı adresi
 * burada yer almaz.
 */
export type SubmissionEmailInput = {
  product_id: string;
  product_name: string | null | undefined;
  /** `APP_URL` (sonda `/` yok); tanımlı değilse bağlantı satırı eklenmez. */
  app_url?: string;
};

export type SubmissionEmailContent = Omit<EmailMessage, "to">;

function display_product_name(name: string | null | undefined): string {
  const trimmed = name?.trim();
  return trimmed ? trimmed : "Ürün";
}

function build_review_url(app_url: string | undefined, product_id: string): string | null {
  const id = product_id.trim();
  if (!app_url || !id) return null;
  return `${app_url}/review/${encodeURIComponent(id)}`;
}

export function build_submission_email(input: SubmissionEmailInput): SubmissionEmailContent {
  const name = display_product_name(input.product_name);
  const review_url = build_review_url(input.app_url, input.product_id);

  const lines = [
    "Merhaba,",
    "",
    `"${name}" ürünü incelemeye gönderildi ve inceleme kuyruğunda bekliyor.`,
  ];
  if (review_url) {
    lines.push("", `İnceleme: ${review_url}`);
  }
  lines.push("", "Divizyon Marketplace");

  return {
    subject: `İncelemeye yeni ürün gönderildi: ${name}`,
    text: lines.join("\n"),
  };
}
