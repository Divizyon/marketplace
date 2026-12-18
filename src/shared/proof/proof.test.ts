import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { approval_proof_expires_at, is_usable_approval_proof_key, sign_approval_proof } =
  await import("./proof");

// Sentetik değerler; gerçek kayıt ya da anahtar değildir.
/** divizyon-veri product_approval.test.sql'deki test anahtarıyla aynı biçim: `repeat('a', 32)`. */
const SQL_TEST_KEY = "a".repeat(32);

/**
 * İmzalanan mesajlar, `features/review/decision/proof.ts · approval_proof_message`'ın aynı sentetik
 * girdilerle ürettiği metnin birebir aynısıdır (shared, features'tan import etmez). Mesajın kuruluşu
 * review'daki testlerde denetlenir; burada yalnızca imza denetlenir.
 */
const PUBLISH_MESSAGE = [
  "marketplace.publish_product.v1",
  "00000000-0000-4000-8000-0000000000aa",
  "00000000-0000-4000-8000-000000000001",
  "2026-12-08T10:00:00.123456+00:00",
  "",
  "",
  "live_demo",
  "1796731230",
  "https://demo.example.test/app",
].join("\n");

const REVISION_MESSAGE = [
  "marketplace.approve_product_revision.v1",
  "00000000-0000-4000-8000-0000000000aa",
  "00000000-0000-4000-8000-000000000001",
  "2026-12-08T10:00:00.123456+00:00",
  "00000000-0000-4000-8000-000000000021",
  "2026-12-08T11:00:00.654321+00:00",
  "app_store",
  "1796731230",
  "https://apps.apple.com/tr/app/ornek/id123",
].join("\n");

describe("sign_approval_proof · SQL ile aynı anahtar biçimi", () => {
  // Beklenen değerler Node'dan bağımsız olarak openssl ile üretildi; SQL tarafındaki
  // `extensions.hmac(<mesaj>, repeat('a', 32), 'sha256')` hesabının birebir karşılığıdır:
  //   printf '%s' "$MESAJ" | openssl dgst -sha256 -hmac "$(printf 'a%.0s' $(seq 32))"
  it("ilk yayın sabit vektörü", () => {
    expect(sign_approval_proof(PUBLISH_MESSAGE, SQL_TEST_KEY)).toBe(
      "445122666ce63a4f9e070e6958e7f05469398cecc1c3503c1beae2cd9e4afe41",
    );
  });

  it("revizyon onayı sabit vektörü", () => {
    expect(sign_approval_proof(REVISION_MESSAGE, SQL_TEST_KEY)).toBe(
      "1703f8f2c4bdffa5952dd653f72660eb1f9f85d232e6ac8e02851e2f65ec07b6",
    );
  });

  it("anahtar metnin UTF-8 baytlarıdır (çok baytlı karakter)", () => {
    // 'ğ' UTF-8'de c4 9f; openssl -macopt hexkey:c49f…(16 kez) ile üretildi.
    expect(sign_approval_proof(PUBLISH_MESSAGE, "ğ".repeat(16))).toBe(
      "cb3c16ce3dea48293d23e68bcf2377ea891de0446be80b847a6b3445c128ffa5",
    );
  });

  it("hex görünümlü anahtar çözülmez, metin olarak kullanılır", () => {
    const hex_looking = "0123456789abcdef".repeat(4);
    const signature = sign_approval_proof(PUBLISH_MESSAGE, hex_looking);
    // openssl -hmac (metin baytları)
    expect(signature).toBe("881e8a9ee7f6b20c7091dcafd945842c05d34da159d763a4c4109bd81326fa82");
    // openssl -macopt hexkey: (hex çözülmüş baytlar) — bu OLMAMALI
    expect(signature).not.toBe("934f3425b3d5b6028be16d268ac6bc50666442160447a513960ba7972b1459c7");
  });

  it("imza 64 karakter küçük harf hex", () => {
    expect(sign_approval_proof("x", SQL_TEST_KEY)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("is_usable_approval_proof_key · SQL octet_length(v_key) >= 32", () => {
  it("eksik ya da 32 bayttan kısa anahtar kullanılamaz", () => {
    expect(is_usable_approval_proof_key(undefined)).toBe(false);
    expect(is_usable_approval_proof_key("")).toBe(false);
    expect(is_usable_approval_proof_key("a".repeat(31))).toBe(false);
  });

  it("uzunluk karakterle değil UTF-8 baytla ölçülür", () => {
    expect(is_usable_approval_proof_key("a".repeat(32))).toBe(true);
    expect(is_usable_approval_proof_key("ğ".repeat(16))).toBe(true); // 16 karakter, 32 bayt
    expect(is_usable_approval_proof_key("ğ".repeat(15) + "a")).toBe(false); // 31 bayt
  });
});

describe("approval_proof_expires_at", () => {
  it("expiresAt sunucu saati + 30 sn (Unix saniyesi, aşağı yuvarlanmış)", () => {
    expect(approval_proof_expires_at(1_796_731_200_999)).toBe(1_796_731_230);
  });
});
