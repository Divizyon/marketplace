import "server-only";
import { approval_proof_expires_at, sign_approval_proof } from "@/shared/proof/proof";

/**
 * İletişim isteği bildirim alıcısı sunucu kanıtı (T-115 · divizyon-veri PR #294).
 * `marketplace.get_contact_notification_recipient(p_recipient_id, p_sender_email)` ile birebir aynı
 * sözleşme: çağıran `anon` olduğu için `actor_id` yoktur.
 */
export const CONTACT_RECIPIENT_PROOF_HEADER = "x-marketplace-approval-proof";
export const CONTACT_RECIPIENT_PROOF_OPERATION =
  "marketplace.get_contact_notification_recipient.v1";
export const CONTACT_RECIPIENT_PROOF_PURPOSE = "contact_recipient";

export type ContactRecipientProofInput = {
  recipient_id: string;
  sender_email: string;
};

/**
 * SQL `concat_ws(E'\n', ...)` sırası: işlem adı .v1, purpose, recipient_id, küçük harf sender_email, expiresAt.
 */
export function contact_recipient_proof_message(
  input: ContactRecipientProofInput,
  expires_at: number,
): string {
  return [
    CONTACT_RECIPIENT_PROOF_OPERATION,
    CONTACT_RECIPIENT_PROOF_PURPOSE,
    input.recipient_id.trim().toLowerCase(),
    input.sender_email.trim().toLowerCase(),
    String(expires_at),
  ].join("\n");
}

/** Başlık değeri: `{ purpose: "contact_recipient", expiresAt, signature }` JSON'u. */
export function build_contact_recipient_proof(
  input: ContactRecipientProofInput,
  key: string,
  now_ms: number = Date.now(),
): string {
  const expires_at = approval_proof_expires_at(now_ms);
  return JSON.stringify({
    purpose: CONTACT_RECIPIENT_PROOF_PURPOSE,
    expiresAt: expires_at,
    signature: sign_approval_proof(contact_recipient_proof_message(input, expires_at), key),
  });
}
