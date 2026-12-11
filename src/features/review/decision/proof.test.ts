import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const {
  APPROVAL_PROOF_HEADER,
  RECIPIENTS_PROOF_PURPOSE,
  approval_proof_expires_at,
  approval_proof_message,
  build_approval_proof,
  build_recipients_proof,
  is_usable_approval_proof_key,
  recipients_proof_message,
  sign_approval_proof,
} = await import("./proof");
type ApprovalProofInput = import("./proof").ApprovalProofInput;

// Sentetik kimlikler ve adresler; gerçek kayıt ya da anahtar değildir.
const USER_ID = "00000000-0000-4000-8000-0000000000AA";
const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const REVISION_ID = "00000000-0000-4000-8000-000000000021";
const PRODUCT_VERSION = "2026-12-08T10:00:00.123456+00:00";
const REVISION_VERSION = "2026-12-08T11:00:00.654321+00:00";
const EXPIRES_AT = 1796731230;
/** divizyon-veri product_approval.test.sql'deki test anahtarıyla aynı biçim: `repeat('a', 32)`. */
const SQL_TEST_KEY = "a".repeat(32);

const PUBLISH: ApprovalProofInput = {
  operation: "publish_product",
  user_id: USER_ID,
  product_id: PRODUCT_ID,
  product_version: PRODUCT_VERSION,
  link_type: "live_demo",
  url: "https://demo.example.test/app",
};

const REVISION: ApprovalProofInput = {
  operation: "approve_product_revision",
  user_id: USER_ID,
  product_id: PRODUCT_ID,
  product_version: PRODUCT_VERSION,
  revision_id: REVISION_ID.toUpperCase(),
  revision_version: REVISION_VERSION,
  link_type: "app_store",
  url: "https://apps.apple.com/tr/app/ornek/id123",
};

describe("approval_proof_message", () => {
  it("ilk yayında dokuz satır: sıra SQL concat_ws ile aynı, revizyon alanları boş, sonda LF yok", () => {
    const message = approval_proof_message(PUBLISH, EXPIRES_AT);
    expect(message.split("\n")).toEqual([
      "marketplace.publish_product.v1",
      "00000000-0000-4000-8000-0000000000aa",
      PRODUCT_ID,
      PRODUCT_VERSION,
      "",
      "",
      "live_demo",
      String(EXPIRES_AT),
      "https://demo.example.test/app",
    ]);
    expect(message.endsWith("\n")).toBe(false);
    expect(message).not.toContain("\r");
  });

  it("revizyon onayında revizyon kimliği küçük harf, sürüm metni aynen", () => {
    expect(approval_proof_message(REVISION, EXPIRES_AT).split("\n")).toEqual([
      "marketplace.approve_product_revision.v1",
      "00000000-0000-4000-8000-0000000000aa",
      PRODUCT_ID,
      PRODUCT_VERSION,
      REVISION_ID,
      REVISION_VERSION,
      "app_store",
      String(EXPIRES_AT),
      "https://apps.apple.com/tr/app/ornek/id123",
    ]);
  });

  it("UUID'leri küçük harfe çevirir; sürüm metni ve adres değişmez", () => {
    const message = approval_proof_message(
      { ...PUBLISH, product_id: PRODUCT_ID.toUpperCase(), url: "https://Demo.example.test/A" },
      EXPIRES_AT,
    );
    const lines = message.split("\n");
    expect(lines[1]).toBe(USER_ID.toLowerCase());
    expect(lines[2]).toBe(PRODUCT_ID.toLowerCase());
    expect(lines[3]).toBe(PRODUCT_VERSION);
    expect(lines[8]).toBe("https://Demo.example.test/A");
  });
});

describe("sign_approval_proof · SQL ile aynı anahtar biçimi", () => {
  // Beklenen değerler Node'dan bağımsız olarak openssl ile üretildi; SQL tarafındaki
  // `extensions.hmac(<mesaj>, repeat('a', 32), 'sha256')` hesabının birebir karşılığıdır:
  //   printf '%s' "$MESAJ" | openssl dgst -sha256 -hmac "$(printf 'a%.0s' $(seq 32))"
  it("ilk yayın sabit vektörü", () => {
    expect(sign_approval_proof(approval_proof_message(PUBLISH, EXPIRES_AT), SQL_TEST_KEY)).toBe(
      "445122666ce63a4f9e070e6958e7f05469398cecc1c3503c1beae2cd9e4afe41",
    );
  });

  it("revizyon onayı sabit vektörü", () => {
    expect(sign_approval_proof(approval_proof_message(REVISION, EXPIRES_AT), SQL_TEST_KEY)).toBe(
      "1703f8f2c4bdffa5952dd653f72660eb1f9f85d232e6ac8e02851e2f65ec07b6",
    );
  });

  it("anahtar metnin UTF-8 baytlarıdır (çok baytlı karakter)", () => {
    // 'ğ' UTF-8'de c4 9f; openssl -macopt hexkey:c49f…(16 kez) ile üretildi.
    expect(sign_approval_proof(approval_proof_message(PUBLISH, EXPIRES_AT), "ğ".repeat(16))).toBe(
      "cb3c16ce3dea48293d23e68bcf2377ea891de0446be80b847a6b3445c128ffa5",
    );
  });

  it("hex görünümlü anahtar çözülmez, metin olarak kullanılır", () => {
    const hex_looking = "0123456789abcdef".repeat(4);
    const signature = sign_approval_proof(approval_proof_message(PUBLISH, EXPIRES_AT), hex_looking);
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

describe("build_approval_proof", () => {
  it("expiresAt sunucu saati + 30 sn (Unix saniyesi, aşağı yuvarlanmış)", () => {
    expect(approval_proof_expires_at(1_796_731_200_999)).toBe(1_796_731_230);
  });

  it("ilk yayın başlığı: revisionVersion null, imza aynı mesajın HMAC'i", () => {
    const now_ms = (EXPIRES_AT - 30) * 1000 + 500;
    const header = JSON.parse(build_approval_proof(PUBLISH, SQL_TEST_KEY, now_ms));
    expect(header).toEqual({
      productVersion: PRODUCT_VERSION,
      revisionVersion: null,
      linkType: "live_demo",
      expiresAt: EXPIRES_AT,
      signature: "445122666ce63a4f9e070e6958e7f05469398cecc1c3503c1beae2cd9e4afe41",
    });
    expect(Object.keys(header)).toEqual([
      "productVersion",
      "revisionVersion",
      "linkType",
      "expiresAt",
      "signature",
    ]);
  });

  it("revizyon başlığı revizyon sürüm metnini taşır; başlık 512 baytı aşmaz", () => {
    const value = build_approval_proof(REVISION, SQL_TEST_KEY, (EXPIRES_AT - 30) * 1000);
    expect(JSON.parse(value)).toMatchObject({
      productVersion: PRODUCT_VERSION,
      revisionVersion: REVISION_VERSION,
      linkType: "app_store",
      expiresAt: EXPIRES_AT,
      signature: "1703f8f2c4bdffa5952dd653f72660eb1f9f85d232e6ac8e02851e2f65ec07b6",
    });
    expect(Buffer.byteLength(value, "utf8")).toBeLessThanOrEqual(512);
  });

  it("başlık adı sözleşmedeki gibi", () => {
    expect(APPROVAL_PROOF_HEADER).toBe("x-marketplace-approval-proof");
  });
});

describe("build_recipients_proof · bildirim alıcıları kanıtı", () => {
  it("amaç (recipients) ve ürün kimliğini içerir, onay kanıtından farklıdır", () => {
    const message = recipients_proof_message(
      { user_id: USER_ID, product_id: PRODUCT_ID.toUpperCase() },
      EXPIRES_AT,
    );
    expect(message.split("\n")).toEqual([
      "marketplace.get_product_notification_recipients.v1",
      "recipients",
      USER_ID.toLowerCase(),
      PRODUCT_ID.toLowerCase(),
      String(EXPIRES_AT),
    ]);
    expect(message).not.toBe(approval_proof_message(PUBLISH, EXPIRES_AT));

    const value = build_recipients_proof(
      { user_id: USER_ID, product_id: PRODUCT_ID },
      SQL_TEST_KEY,
      (EXPIRES_AT - 30) * 1000,
    );
    const header = JSON.parse(value);
    expect(header).toEqual({
      purpose: RECIPIENTS_PROOF_PURPOSE,
      expiresAt: EXPIRES_AT,
      signature: sign_approval_proof(message, SQL_TEST_KEY),
    });
    expect(Buffer.byteLength(value, "utf8")).toBeLessThanOrEqual(512);
  });
});
