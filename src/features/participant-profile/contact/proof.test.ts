import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  build_contact_recipient_proof,
  CONTACT_RECIPIENT_PROOF_OPERATION,
  CONTACT_RECIPIENT_PROOF_PURPOSE,
  contact_recipient_proof_message,
} from "./proof";

const KEY = "k".repeat(32);
const RECIPIENT_ID = "00000000-0000-4000-8000-000000000001";

describe("contact/proof (divizyon-veri PR #294)", () => {
  it("builds message without actor_id and normalizes recipient_id and sender_email", () => {
    const msg = contact_recipient_proof_message(
      { recipient_id: RECIPIENT_ID.toUpperCase(), sender_email: " Ali@Example.COM " },
      1_800_000_030,
    );
    expect(msg).toBe(
      [
        CONTACT_RECIPIENT_PROOF_OPERATION,
        CONTACT_RECIPIENT_PROOF_PURPOSE,
        RECIPIENT_ID,
        "ali@example.com",
        "1800000030",
      ].join("\n"),
    );
  });

  it("serializes JSON proof header with purpose contact_recipient, expiresAt, and 64-hex signature", () => {
    const raw = build_contact_recipient_proof(
      { recipient_id: RECIPIENT_ID, sender_email: "ali@example.com" },
      KEY,
      1_800_000_000_000,
    );
    const parsed = JSON.parse(raw) as { purpose: string; expiresAt: number; signature: string };
    expect(parsed.purpose).toBe("contact_recipient");
    expect(parsed.expiresAt).toBe(1_800_000_030);
    expect(parsed.signature).toMatch(/^[0-9a-f]{64}$/);
  });
});
