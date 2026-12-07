import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const {
  buildSubmissionProof,
  isUsableProofKey,
  SUBMISSION_PROOF_HEADER,
  SUBMISSION_PROOF_TTL_SECONDS,
  submissionProofMessage,
} = await import("./submission-proof");

// Sentetik değerler; gerçek anahtar kullanılmaz.
const KEY = "k".repeat(32);
const INPUT = {
  userId: "00000000-0000-4000-8000-0000000000AA",
  productId: "00000000-0000-4000-8000-0000000000BB",
  version: "2026-12-07T10:00:00.123456+00:00",
  linkType: "app_store" as const,
  url: "https://apps.example.com/Uygulama?id=1",
};

describe("submission proof (divizyon-veri · urun-gonderimi.md)", () => {
  it("başlık adı sözleşmedeki gibidir", () => {
    expect(SUBMISSION_PROOF_HEADER).toBe("x-marketplace-submission-proof");
  });

  it("mesaj alanları sırayla tek LF ile birleşir; UUID'ler küçük harf, sonda LF yok", () => {
    expect(submissionProofMessage(INPUT, 1_796_700_030)).toBe(
      [
        "marketplace.submit_product.v1",
        "00000000-0000-4000-8000-0000000000aa",
        "00000000-0000-4000-8000-0000000000bb",
        "2026-12-07T10:00:00.123456+00:00",
        "app_store",
        "1796700030",
        // Adres DB'den geldiği gibi imzalanır (büyük harf ve sorgu korunur).
        "https://apps.example.com/Uygulama?id=1",
      ].join("\n"),
    );
  });

  it("değer: sürüm aynen, son geçerlilik şimdi + 30 sn, küçük harf hex HMAC-SHA256", () => {
    const nowMs = 1_796_700_000_999;
    const proof = JSON.parse(buildSubmissionProof(INPUT, KEY, nowMs));
    const expiresAt = 1_796_700_000 + SUBMISSION_PROOF_TTL_SECONDS;
    expect(proof).toEqual({
      version: INPUT.version,
      linkType: "app_store",
      expiresAt,
      signature: createHmac("sha256", KEY)
        .update(submissionProofMessage(INPUT, expiresAt), "utf8")
        .digest("hex"),
    });
    expect(proof.signature).toMatch(/^[0-9a-f]{64}$/);
    // DB 512 bayttan uzun başlığı reddeder.
    expect(Buffer.byteLength(JSON.stringify(proof))).toBeLessThan(512);
  });

  it("anahtar en az 32 bayt olmalı", () => {
    expect(isUsableProofKey(undefined)).toBe(false);
    expect(isUsableProofKey("")).toBe(false);
    expect(isUsableProofKey("k".repeat(31))).toBe(false);
    expect(isUsableProofKey(KEY)).toBe(true);
  });
});
