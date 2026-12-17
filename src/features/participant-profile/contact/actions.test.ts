import { beforeEach, describe, expect, it, vi } from "vitest";
import { fail, ok } from "@/shared/result";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  callSendContactRequest: vi.fn(),
  requireUser: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => mocks.revalidatePath(...args),
}));
vi.mock("@/lib/env", () => ({
  optionalServerEnv: () => ({}),
}));
vi.mock("@/lib/auth/session", () => ({
  requireUser: (...args: unknown[]) => mocks.requireUser(...args),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: () => mocks.createClient(),
}));
vi.mock("./rpc", () => ({
  callSendContactRequest: (...args: unknown[]) => mocks.callSendContactRequest(...args),
  saveContactRequestsEnabled: vi.fn(),
  insertContactBlock: vi.fn(),
  deleteContactBlock: vi.fn(),
}));

import { submitContactRequest } from "./actions";

const RECIPIENT_ID = "00000000-0000-4000-8000-000000000001";

function validForm() {
  const fd = new FormData();
  fd.set("recipient_id", RECIPIENT_ID);
  fd.set("sender_name", "Ali Veli");
  fd.set("sender_email", "ali@example.com");
  fd.set("message", "Merhaba!");
  fd.set("turnstile_token", "valid-token");
  return fd;
}

describe("submitContactRequest (T-115)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createClient.mockResolvedValue({});
  });

  it("does NOT call send_contact_request RPC when Turnstile verification fails", async () => {
    const verify_bot = vi.fn().mockResolvedValueOnce(fail("Bot doğrulaması geçemedi."));
    const notify = vi.fn();

    const state = await submitContactRequest(validForm(), { verify_bot, notify });

    expect(state).toEqual({ error: "Bot doğrulaması geçemedi." });
    expect(mocks.callSendContactRequest).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it("maps rate limit and closed-profile RPC hints to Turkish messages", async () => {
    const verify_bot = vi.fn().mockResolvedValue(ok(true));

    mocks.callSendContactRequest.mockResolvedValueOnce({
      error: { code: "54000", hint: "recipient_daily_limit", message: "limit" },
    });
    expect(await submitContactRequest(validForm(), { verify_bot })).toEqual({
      error: "Bu katılımcıya 24 saat içinde yalnızca bir istek gönderebilirsin.",
    });

    mocks.callSendContactRequest.mockResolvedValueOnce({
      error: { code: "54000", hint: "sender_hourly_limit", message: "limit" },
    });
    expect(await submitContactRequest(validForm(), { verify_bot })).toEqual({
      error: "Bir saatte en fazla 5 iletişim isteği gönderebilirsin.",
    });

    mocks.callSendContactRequest.mockResolvedValueOnce({
      error: { code: "54000", hint: "try_later", message: "limit" },
    });
    expect(await submitContactRequest(validForm(), { verify_bot })).toEqual({
      error: "Şu anda istek gönderilemiyor, daha sonra tekrar dene.",
    });
  });

  it("returns sent=true even if email notification throws, and never leaks recipient email", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const verify_bot = vi.fn().mockResolvedValueOnce(ok(true));
    mocks.callSendContactRequest.mockResolvedValueOnce({ error: null });
    const notify = vi.fn().mockRejectedValueOnce(new Error("email failed"));

    const state = await submitContactRequest(validForm(), { verify_bot, notify });

    expect(state).toEqual({ success: true, sent: true });
    expect(JSON.stringify(state)).not.toContain("@");
    errorSpy.mockRestore();
  });
});
