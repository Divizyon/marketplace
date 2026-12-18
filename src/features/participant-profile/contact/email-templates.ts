import { sanitizeSenderName } from "./schemas";

/**
 * Gelen iletişim isteği e-posta şablonu (T-115 · AC-7.2.3-02).
 * Reply-To kullanılmaz; gönderenin adı, e-posta adresi ve mesajı düz metin gövdesinde yer alır.
 */
export type ContactNotificationEmailInput = {
  recipient_name: string | null;
  sender_name: string;
  sender_email: string;
  message: string;
  app_url?: string | undefined;
};

export function buildContactNotificationEmail(input: ContactNotificationEmailInput): {
  subject: string;
  text: string;
} {
  const safeSenderName = sanitizeSenderName(input.sender_name);
  const greeting = input.recipient_name?.trim()
    ? `Merhaba ${input.recipient_name.trim()},`
    : "Merhaba,";

  const lines = [
    greeting,
    "",
    "Divizyon Marketplace profilin üzerinden yeni bir iletişim isteği aldın.",
    "",
    `Gönderen: ${safeSenderName}`,
    `E-posta: ${input.sender_email}`,
    "",
    "Mesaj:",
    input.message,
  ];

  if (input.app_url) {
    lines.push(
      "",
      `Gelen isteklerini ve engelleme ayarlarını yönetmek için: ${input.app_url}/profile/settings`,
    );
  }

  return {
    subject: `Yeni iletişim isteği · ${safeSenderName}`,
    text: lines.join("\n"),
  };
}
