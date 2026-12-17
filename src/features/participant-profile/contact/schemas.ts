import { fail, ok, type Result } from "@/shared/result";

export const SENDER_NAME_MAX = 100;
export const SENDER_EMAIL_MAX = 254;
export const MESSAGE_MAX = 1000;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export type ParsedContactRequest = {
  recipient_id: string;
  sender_name: string;
  sender_email: string;
  message: string;
  turnstile_token: string;
};

function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/**
 * Gönderen adındaki CR/LF ve diğer kontrol karakterlerini boşlukla değiştirir, ardışık boşlukları
 * tek boşluğa indirip kırpar (e-posta konu satırı enjeksiyonuna karşı).
 */
export function sanitizeSenderName(raw: string): string {
  return raw
    // eslint-disable-next-line no-control-regex -- CR/LF ve kontrol karakterlerini e-posta başlığına karşı temizler.
    .replace(/[\r\n\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Ziyaretçi iletişim isteği form girdisini doğrular (T-115 · AC-7.2.3-02/03).
 * DB `send_contact_request` kurallarıyla birebir aynı sınırlar: ad 1–100, geçerli e-posta ≤254
 * (kırpılıp küçük harfe çevrilir), mesaj 1–1.000.
 */
export function parseContactRequestForm(formData: FormData): Result<ParsedContactRequest> {
  const recipient_id = readString(formData, "recipient_id").trim().toLowerCase();
  if (!UUID_PATTERN.test(recipient_id)) {
    return fail("Geçersiz profil bilgisi.");
  }

  const sender_name = sanitizeSenderName(readString(formData, "sender_name"));
  if (sender_name.length < 1 || sender_name.length > SENDER_NAME_MAX) {
    return fail(`Ad 1 ile ${SENDER_NAME_MAX} karakter arasında olmalı.`);
  }

  const sender_email = readString(formData, "sender_email").trim().toLowerCase();
  if (
    sender_email.length === 0 ||
    sender_email.length > SENDER_EMAIL_MAX ||
    !EMAIL_PATTERN.test(sender_email)
  ) {
    return fail("Geçerli bir e-posta adresi gir.");
  }

  const message = readString(formData, "message").trim();
  if (message.length < 1 || message.length > MESSAGE_MAX) {
    return fail("Mesaj 1 ile 1.000 karakter arasında olmalı.");
  }

  const turnstile_token = readString(formData, "turnstile_token").trim();
  if (!turnstile_token) {
    return fail("Bot doğrulaması tamamlanmadı. Lütfen doğrulamayı tamamlayıp tekrar dene.");
  }

  return ok({
    recipient_id,
    sender_name,
    sender_email,
    message,
    turnstile_token,
  });
}

export function parseContactEnabledForm(formData: FormData): Result<boolean> {
  const raw = readString(formData, "accepts_contact_requests").trim();
  if (raw === "true") return ok(true);
  if (raw === "false") return ok(false);
  return fail("Geçersiz iletişim isteği ayarı.");
}

export function parseBlockEmailForm(formData: FormData): Result<string> {
  const email = readString(formData, "email").trim().toLowerCase();
  if (email.length === 0 || email.length > SENDER_EMAIL_MAX || !EMAIL_PATTERN.test(email)) {
    return fail("Geçerli bir e-posta adresi gerekli.");
  }
  return ok(email);
}
