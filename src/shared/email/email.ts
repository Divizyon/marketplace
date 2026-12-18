import "server-only";
import { Resend } from "resend";
import type { EmailConfig } from "./email-config";

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
};

export type EmailSendResult =
  | { status: "sent" }
  | { status: "logged" }
  | { status: "blocked_by_allowlist" }
  | { status: "failed"; error: string };

export interface EmailSender {
  send(message: EmailMessage): Promise<EmailSendResult>;
}

/** Loglarda kişisel veri sızdırmamak için adresi `a***@alan.com` biçiminde maskeler. */
export function mask_email(email: string): string {
  const trimmed = email.trim();
  const at_index = trimmed.indexOf("@");
  if (at_index <= 0 || at_index === trimmed.length - 1) return "***";
  const local = trimmed.slice(0, at_index);
  const domain = trimmed.slice(at_index + 1);
  return `${local[0]}***@${domain}`;
}

/** Anahtar veya gönderen adres tanımlı değilken kullanılan sahte/log adaptörü. */
export class LogEmailSender implements EmailSender {
  async send(message: EmailMessage): Promise<EmailSendResult> {
    console.info("[review] email_logged:", mask_email(message.to), message.subject);
    return { status: "logged" };
  }
}

type ResendClient = Pick<Resend, "emails">;

/** Resend API üzerinden düz metin e-posta gönderir; hataları fırlatmaz, sonuç olarak döner. */
export class ResendEmailSender implements EmailSender {
  private readonly from: string;
  private readonly client: ResendClient;

  constructor(api_key: string, from: string, client?: ResendClient) {
    this.from = from;
    this.client = client ?? new Resend(api_key);
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    try {
      const response = await this.client.emails.send({
        from: this.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
      });
      if (response.error) {
        const error_message = response.error.message || "resend_error";
        console.error("[review] email_send_failed:", mask_email(message.to), error_message);
        return { status: "failed", error: error_message };
      }
      return { status: "sent" };
    } catch (error) {
      const error_message = error instanceof Error ? error.message : "bilinmeyen hata";
      console.error("[review] email_send_failed:", mask_email(message.to), error_message);
      return { status: "failed", error: error_message };
    }
  }
}

/**
 * Production (`VERCEL_ENV === "production"`) dışında izin listesinde olmayan adreslere
 * gönderimi engeller ve maskeli log yazar.
 */
export class AllowlistEmailSender implements EmailSender {
  private readonly inner: EmailSender;
  private readonly allowlist: ReadonlySet<string>;
  private readonly is_production: boolean;

  constructor(inner: EmailSender, allowlist: ReadonlySet<string>, is_production: boolean) {
    this.inner = inner;
    this.allowlist = allowlist;
    this.is_production = is_production;
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    if (!this.is_production) {
      const normalized = message.to.trim().toLowerCase();
      if (!this.allowlist.has(normalized)) {
        console.info(
          "[review] email_blocked_by_allowlist:",
          mask_email(message.to),
          message.subject,
        );
        return { status: "blocked_by_allowlist" };
      }
    }
    return this.inner.send(message);
  }
}

export function create_email_sender(config: EmailConfig): EmailSender {
  const base: EmailSender =
    config.resend_api_key && config.from
      ? new ResendEmailSender(config.resend_api_key, config.from)
      : new LogEmailSender();
  return new AllowlistEmailSender(base, config.allowlist, config.is_production);
}
