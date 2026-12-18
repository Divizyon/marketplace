import "server-only";
import { createHmac } from "node:crypto";

/**
 * Sunucu kanıtının ortak imza parçaları: anahtar kontrolü, süre ve HMAC imzası. Mesajı kuran ve
 * başlığı üreten fonksiyonlar işlemi kullanan feature'dadır (ör. `features/review/decision/proof.ts`).
 *
 * Anahtar biçimi SQL ile birebir aynıdır: anahtar METİNDİR, UTF-8 baytları doğrudan HMAC anahtarı
 * olur; hex ya da base64 olarak çözülmez.
 *   SQL: `extensions.hmac(concat_ws(E'\n', ...), v_key, 'sha256')`  (pgcrypto hmac(text, text, text))
 *   SQL: `coalesce(octet_length(v_key), 0) < 32` → reddedilir
 * Bu yüzden uzunluk karakterle değil UTF-8 bayt sayısıyla ölçülür. Anahtar kırpılmaz.
 */
export const APPROVAL_PROOF_TTL_SECONDS = 30;
/** SQL `octet_length(v_key) < 32` ile aynı sınır. */
export const APPROVAL_PROOF_MIN_KEY_BYTES = 32;

/** Anahtar kullanılabilir mi: tanımlı ve UTF-8 olarak en az 32 bayt (SQL ile aynı ölçü). */
export function is_usable_approval_proof_key(key: string | undefined): key is string {
  return !!key && Buffer.byteLength(key, "utf8") >= APPROVAL_PROOF_MIN_KEY_BYTES;
}

/** Sona erme zamanı: Unix saniyesi, sunucu saati + 30. */
export function approval_proof_expires_at(now_ms: number): number {
  return Math.floor(now_ms / 1000) + APPROVAL_PROOF_TTL_SECONDS;
}

/** HMAC-SHA256, küçük harf hex. Anahtar metnin UTF-8 baytlarıdır (SQL ile aynı). */
export function sign_approval_proof(message: string, key: string): string {
  return createHmac("sha256", Buffer.from(key, "utf8")).update(message, "utf8").digest("hex");
}
