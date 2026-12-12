import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const {
  TRANSFER_RECIPIENT_PROOF_HEADER,
  build_transfer_recipient_proof,
  transfer_recipient_proof_message,
} = await import("./transfer-proof");

// Sentetik kimlikler; gerçek kayıt ya da anahtar değildir.
const USER_ID = "00000000-0000-4000-8000-0000000000AA";
const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const EXPIRES_AT = 1796731230;
/** divizyon-veri testlerindeki anahtar biçimi: `repeat('a', 32)`. */
const SQL_TEST_KEY = "a".repeat(32);

describe("transfer_recipient_proof_message (divizyon-veri sahiplik-devri.md · Devir alıcısı)", () => {
  it("sıra: operation, purpose, auth.uid(), ürün, expiresAt; UUID'ler küçük harf, sonda LF yok", () => {
    const message = transfer_recipient_proof_message(
      { user_id: USER_ID, product_id: PRODUCT_ID.toUpperCase() },
      EXPIRES_AT,
    );
    expect(message.split("\n")).toEqual([
      "marketplace.get_ownership_transfer_recipient.v1",
      "ownership_transfer_recipient",
      "00000000-0000-4000-8000-0000000000aa",
      "00000000-0000-4000-8000-000000000001",
      "1796731230",
    ]);
    expect(message.endsWith("\n")).toBe(false);
  });
});

describe("build_transfer_recipient_proof", () => {
  it("başlık adı onay ve alıcı kanıtlarıyla aynıdır", () => {
    expect(TRANSFER_RECIPIENT_PROOF_HEADER).toBe("x-marketplace-approval-proof");
  });

  it("purpose, expiresAt (+30 sn) ve SQL ile aynı imza", () => {
    const header = JSON.parse(
      build_transfer_recipient_proof(
        { user_id: USER_ID, product_id: PRODUCT_ID },
        SQL_TEST_KEY,
        (EXPIRES_AT - 30) * 1000 + 500,
      ),
    );
    // İmza Node'dan bağımsız olarak openssl ile üretildi (SQL `extensions.hmac` karşılığı):
    //   printf '%s' "$MESAJ" | openssl dgst -sha256 -hmac "$(printf 'a%.0s' $(seq 32))"
    expect(header).toEqual({
      purpose: "ownership_transfer_recipient",
      expiresAt: EXPIRES_AT,
      signature: "4ad155aeb91739c1440ef9df9ec3f4a0bac253e30e26b92076d05fe09c76a777",
    });
  });

  it("başlık 512 bayt sınırının altındadır", () => {
    const value = build_transfer_recipient_proof(
      { user_id: USER_ID, product_id: PRODUCT_ID },
      SQL_TEST_KEY,
    );
    expect(Buffer.byteLength(value, "utf8")).toBeLessThan(512);
  });
});
