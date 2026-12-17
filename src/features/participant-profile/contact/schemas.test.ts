import { describe, expect, it } from "vitest";
import {
  MESSAGE_MAX,
  parseBlockEmailForm,
  parseContactEnabledForm,
  parseContactRequestForm,
} from "./schemas";

const VALID_UUID = "00000000-0000-4000-8000-000000000001";

function buildForm(overrides: Record<string, string> = {}) {
  const fd = new FormData();
  const values: Record<string, string> = {
    recipient_id: VALID_UUID,
    sender_name: " Ali Veli ",
    sender_email: " Ali@Example.COM ",
    message: " Merhaba! ",
    turnstile_token: "token-123",
    ...overrides,
  };
  for (const [key, value] of Object.entries(values)) {
    fd.set(key, value);
  }
  return fd;
}

describe("contact/schemas", () => {
  it("normalizes valid contact request fields", () => {
    const res = parseContactRequestForm(buildForm());
    expect(res).toEqual({
      ok: true,
      data: {
        recipient_id: VALID_UUID,
        sender_name: "Ali Veli",
        sender_email: "ali@example.com",
        message: "Merhaba!",
        turnstile_token: "token-123",
      },
    });
  });

  it("rejects missing turnstile token, invalid email, and message over 1000 chars", () => {
    expect(parseContactRequestForm(buildForm({ turnstile_token: "   " })).ok).toBe(false);
    expect(parseContactRequestForm(buildForm({ sender_email: "gecersiz" })).ok).toBe(false);
    expect(parseContactRequestForm(buildForm({ message: "a".repeat(MESSAGE_MAX + 1) })).ok).toBe(
      false,
    );
    expect(parseContactRequestForm(buildForm({ sender_name: "   " })).ok).toBe(false);
  });

  it("parses accepts_contact_requests boolean and block email", () => {
    const fd = new FormData();
    fd.set("accepts_contact_requests", "true");
    expect(parseContactEnabledForm(fd)).toEqual({ ok: true, data: true });

    const blockFd = new FormData();
    blockFd.set("email", " Engel@Example.COM ");
    expect(parseBlockEmailForm(blockFd)).toEqual({ ok: true, data: "engel@example.com" });
  });
});
