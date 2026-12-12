import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const {
  APPROVAL_PROOF_HEADER,
  RECIPIENTS_PROOF_PURPOSE,
  approval_proof_message,
  build_approval_proof,
  build_recipients_proof,
  recipients_proof_message,
} = await import("./proof");
const { sign_approval_proof } = await import("@/shared/proof/proof");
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

describe("build_approval_proof", () => {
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
