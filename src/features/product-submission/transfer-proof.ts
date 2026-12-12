import "server-only";
import { approval_proof_expires_at, sign_approval_proof } from "@/shared/proof/proof";

/**
 * Devir alıcısı kanıtı (T-017 · AC-1.7.2-03). Sözleşme: divizyon-veri
 * `docs/marketplace/sahiplik-devri.md` · "Devir alıcısı" (#222) ve
 * `marketplace.get_ownership_transfer_recipient`.
 *
 * Next.js sunucusu yalnızca bu RPC çağrısına `x-marketplace-approval-proof` başlığını ekler; böylece
 * yeni sahibin adresi tarayıcıdan Data API ile okunamaz. Anahtar `MARKETPLACE_APPROVAL_PROOF_KEY`
 * (Vault'taki `marketplace_approval_proof_key` ile aynı); anahtar kontrolü, süre (+30 sn) ve
 * HMAC-SHA256 imzası `shared/proof`'tadır. Başka bir RPC'nin kanıtı bu fonksiyonda geçerli değildir.
 */
export const TRANSFER_RECIPIENT_PROOF_HEADER = "x-marketplace-approval-proof";
export const TRANSFER_RECIPIENT_PROOF_OPERATION = "marketplace.get_ownership_transfer_recipient.v1";
export const TRANSFER_RECIPIENT_PROOF_PURPOSE = "ownership_transfer_recipient";

export type TransferRecipientProofInput = {
  /** Oturumdaki kullanıcı, yani devri yapan eski sahip (SQL: `auth.uid()`). */
  user_id: string;
  product_id: string;
};

/**
 * İmzalanan mesaj: operation, purpose, `auth.uid()`, ürün kimliği, `expiresAt`. Tek LF ile birleşir,
 * sonda LF yok; UUID'ler küçük harf.
 */
export function transfer_recipient_proof_message(
  input: TransferRecipientProofInput,
  expires_at: number,
): string {
  return [
    TRANSFER_RECIPIENT_PROOF_OPERATION,
    TRANSFER_RECIPIENT_PROOF_PURPOSE,
    input.user_id.toLowerCase(),
    input.product_id.toLowerCase(),
    String(expires_at),
  ].join("\n");
}

/** Başlık değeri: `{ purpose, expiresAt, signature }` JSON'u. */
export function build_transfer_recipient_proof(
  input: TransferRecipientProofInput,
  key: string,
  now_ms: number = Date.now(),
): string {
  const expires_at = approval_proof_expires_at(now_ms);
  return JSON.stringify({
    purpose: TRANSFER_RECIPIENT_PROOF_PURPOSE,
    expiresAt: expires_at,
    signature: sign_approval_proof(transfer_recipient_proof_message(input, expires_at), key),
  });
}
