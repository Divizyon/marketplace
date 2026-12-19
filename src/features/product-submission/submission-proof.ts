import "server-only";
import { createHmac } from "node:crypto";
import type { CheckedLinkType } from "./links-types";

/**
 * İncelemeye gönderimde sunucu bağlantı kanıtı (T-014). Sözleşme: divizyon-veri
 * docs/marketplace/urun-gonderimi.md · "Sunucu bağlantı kanıtı" (#125).
 *
 * Next.js sunucusu kayıtlı Canlı Demo ya da mağaza adresini yeniden kontrol eder; başarılı sonucu
 * HMAC-SHA256 ile imzalar ve `submit_product` isteğine başlık olarak ekler. DB aynı anahtarla
 * (Vault · `marketplace_submission_proof_key`) imzayı, sürümü ve süreyi doğrular.
 *  - Mesaj: önek, kullanıcı, ürün, sürüm, bağlantı türü, son geçerlilik, adres; tek LF ile, sonda LF yok
 *  - UUID'ler küçük harf; sürüm DB'nin döndürdüğü tam metin; adres DB'den geldiği gibi
 *  - Anahtar loglara ve istemciye girmez
 *
 * Video kanıtı (T-157, divizyon-veri #308 · `product_video_only_link`): birim Yazılım değilse, üründe
 * hiç Canlı Demo / mağaza bağlantısı yoksa ve kayıtlı tanıtım videosu bu istekte ulaşılabilir bulunduysa bağlantı türü
 * `video`, adres ürünün `video_url`'idir. Başlık adı ve biçimi değişmez. Yazılım'da DB reddeder.
 */
export const SUBMISSION_PROOF_HEADER = "x-marketplace-submission-proof";
export const SUBMISSION_PROOF_TTL_SECONDS = 30;
/** DB anahtarın en az 32 bayt olmasını şart koşar; daha kısası her zaman reddedilir. */
export const SUBMISSION_PROOF_MIN_KEY_BYTES = 32;
const MESSAGE_PREFIX = "marketplace.submit_product.v1";

/** Video kanıtının bağlantı türü (T-157). */
export const VIDEO_PROOF_LINK_TYPE = "video";

export type SubmissionProofLinkType = CheckedLinkType | typeof VIDEO_PROOF_LINK_TYPE;

export type SubmissionProofInput = {
  userId: string;
  productId: string;
  /** Ürünün `updated_at` değeri, DB'den geldiği tam metin (mikrosaniye dahil). */
  version: string;
  linkType: SubmissionProofLinkType;
  /** Doğrulanan bağlantının (ya da videonun) DB'deki adresi. */
  url: string;
};

/** Anahtar kullanılabilir mi (tanımlı ve en az 32 bayt). */
export function isUsableProofKey(key: string | undefined): key is string {
  return !!key && Buffer.byteLength(key, "utf8") >= SUBMISSION_PROOF_MIN_KEY_BYTES;
}

/** İmzalanan mesaj (testler ve DB ile birebir aynı sıra). */
export function submissionProofMessage(input: SubmissionProofInput, expiresAt: number): string {
  return [
    MESSAGE_PREFIX,
    input.userId.toLowerCase(),
    input.productId.toLowerCase(),
    input.version,
    input.linkType,
    String(expiresAt),
    input.url,
  ].join("\n");
}

/** Başlık değeri: `{ version, linkType, expiresAt, signature }` JSON'u. */
export function buildSubmissionProof(
  input: SubmissionProofInput,
  key: string,
  nowMs: number = Date.now(),
): string {
  const expiresAt = Math.floor(nowMs / 1000) + SUBMISSION_PROOF_TTL_SECONDS;
  const signature = createHmac("sha256", key)
    .update(submissionProofMessage(input, expiresAt), "utf8")
    .digest("hex");
  return JSON.stringify({ version: input.version, linkType: input.linkType, expiresAt, signature });
}
