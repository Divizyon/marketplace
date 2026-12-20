import "server-only";
import type { CheckedLinkType } from "@/shared/link-check/types";
import { approval_proof_expires_at, sign_approval_proof } from "@/shared/proof/proof";

/**
 * Yayın onayı bağlantı kanıtı (T-020). Sözleşme: divizyon-veri docs/marketplace/yayin-onayi.md
 * (#129 @ 319ffac) ve `marketplace.assert_approval_link_proof`.
 *
 * Next.js sunucusu adayın kayıtlı Canlı Demo / App Store / Play Store bağlantısını bu istekte
 * yeniden kontrol eder (B-15); başarılı sonucu HMAC-SHA256 ile imzalar ve yalnızca onay RPC'sine
 * `x-marketplace-approval-proof` başlığı olarak ekler. Önceki gönderim kanıtı kullanılmaz.
 *
 * Anahtar biçimi SQL ile birebir aynıdır: anahtar METİNDİR, UTF-8 baytları doğrudan HMAC anahtarı
 * olur; hex ya da base64 olarak çözülmez.
 *   SQL: `extensions.hmac(concat_ws(E'\n', ...), v_key, 'sha256')`  (pgcrypto hmac(text, text, text))
 *   SQL: `coalesce(octet_length(v_key), 0) < 32` → reddedilir
 * Bu yüzden uzunluk karakterle değil UTF-8 bayt sayısıyla ölçülür. Anahtar kırpılmaz.
 * Anahtar kontrolü, süre ve imza `shared/proof/proof.ts`'tedir; burada mesaj ve başlık kurulur.
 */
export const APPROVAL_PROOF_HEADER = "x-marketplace-approval-proof";

/**
 * Video kanıtının bağlantı türü (T-157, divizyon-veri T-157): birim Yazılım değilse ve çalışan
 * demo/mağaza bağlantısı yoksa ürünün `video_url`'i bu türle imzalanır. Yazılım'da DB reddeder.
 */
export const VIDEO_PROOF_LINK_TYPE = "video";

export type ApprovalProofLinkType = CheckedLinkType | typeof VIDEO_PROOF_LINK_TYPE;

const OPERATIONS = {
  publish_product: "marketplace.publish_product.v1",
  approve_product_revision: "marketplace.approve_product_revision.v1",
} as const;

export const RECIPIENTS_PROOF_OPERATION = "marketplace.get_product_notification_recipients.v1";
export const RECIPIENTS_PROOF_PURPOSE = "recipients";

export type RecipientsProofInput = {
  /** Oturumdaki Program Ekibi üyesinin kimliği (SQL: `auth.uid()`). */
  user_id: string;
  product_id: string;
};

type ProofBase = {
  /** Oturumdaki Program Ekibi üyesinin kimliği (SQL: `auth.uid()`). */
  user_id: string;
  product_id: string;
  /** Ürünün onay öncesi `updated_at` metni, Supabase'in döndürdüğü gibi. */
  product_version: string;
  link_type: ApprovalProofLinkType;
  /** Doğrulanan bağlantının (ya da videonun) DB'de kayıtlı tam adresi. */
  url: string;
};

export type ApprovalProofInput =
  | (ProofBase & { operation: "publish_product" })
  | (ProofBase & {
      operation: "approve_product_revision";
      revision_id: string;
      /** Revizyonun `updated_at` metni, Supabase'in döndürdüğü gibi. */
      revision_version: string;
    });

/**
 * İmzalanan mesaj. SQL'deki `concat_ws(E'\n', ...)` sırası; tek LF ile birleşir, sonda LF yok.
 * İlk yayında revizyon kimliği ve sürümü boş metindir. UUID'ler küçük harf.
 */
export function approval_proof_message(input: ApprovalProofInput, expires_at: number): string {
  const revision =
    input.operation === "approve_product_revision"
      ? [input.revision_id.toLowerCase(), input.revision_version]
      : ["", ""];
  return [
    OPERATIONS[input.operation],
    input.user_id.toLowerCase(),
    input.product_id.toLowerCase(),
    input.product_version,
    ...revision,
    input.link_type,
    String(expires_at),
    input.url,
  ].join("\n");
}

/** Başlık değeri: `{ productVersion, revisionVersion, linkType, expiresAt, signature }` JSON'u. */
export function build_approval_proof(
  input: ApprovalProofInput,
  key: string,
  now_ms: number = Date.now(),
): string {
  const expires_at = approval_proof_expires_at(now_ms);
  return JSON.stringify({
    productVersion: input.product_version,
    revisionVersion: input.operation === "approve_product_revision" ? input.revision_version : null,
    linkType: input.link_type,
    expiresAt: expires_at,
    signature: sign_approval_proof(approval_proof_message(input, expires_at), key),
  });
}

/**
 * Bildirim alıcıları RPC'si için imzalanan mesaj (divizyon-veri `product_notification.sql`).
 * Amaç (`recipients`) ve ürün kimliğini içerir; yayın onayı kanıtı bu RPC'de geçerli değildir.
 */
export function recipients_proof_message(input: RecipientsProofInput, expires_at: number): string {
  return [
    RECIPIENTS_PROOF_OPERATION,
    RECIPIENTS_PROOF_PURPOSE,
    input.user_id.toLowerCase(),
    input.product_id.toLowerCase(),
    String(expires_at),
  ].join("\n");
}

/** Başlık değeri: `{ purpose: "recipients", expiresAt, signature }` JSON'u. */
export function build_recipients_proof(
  input: RecipientsProofInput,
  key: string,
  now_ms: number = Date.now(),
): string {
  const expires_at = approval_proof_expires_at(now_ms);
  return JSON.stringify({
    purpose: RECIPIENTS_PROOF_PURPOSE,
    expiresAt: expires_at,
    signature: sign_approval_proof(recipients_proof_message(input, expires_at), key),
  });
}
