import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  optionalServerEnv: vi.fn(),
  createClient: vi.fn(),
  callGetContactNotificationRecipient: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({
  optionalServerEnv: () => mocks.optionalServerEnv(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: () => mocks.createClient(),
}));
vi.mock("./rpc", () => ({
  callGetContactNotificationRecipient: (...args: unknown[]) =>
    mocks.callGetContactNotificationRecipient(...args),
}));

import { notifyContactRecipient } from "./notify";

const KEY = "k".repeat(32);
const EVENT = {
  recipient_id: "00000000-0000-4000-8000-000000000001",
  sender_name: "Ali Veli",
  sender_email: "ali@example.com",
  message: "Merhaba, ürününüz hakkında konuşabilir miyiz?",
};

describe("notifyContactRecipient (T-115)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.optionalServerEnv.mockReturnValue({ MARKETPLACE_APPROVAL_PROOF_KEY: KEY });
    mocks.createClient.mockResolvedValue({});
  });

  it("sends plain-text email with sender address in body and no Reply-To", async () => {
    mocks.callGetContactNotificationRecipient.mockResolvedValueOnce({
      data: { email: "alici@example.invalid", name: "Ayşe", surname: "Yılmaz" },
      error: null,
    });
    const send = vi.fn().mockResolvedValueOnce({ status: "sent" });

    await notifyContactRecipient(EVENT, {
      proof_key: KEY,
      config: {
        resend_api_key: undefined,
        from: undefined,
        allowlist: new Set(),
        app_url: "https://marketplace.divizyon.dev",
        is_production: true,
      },
      sender: { send },
    });

    expect(send).toHaveBeenCalledTimes(1);
    const msg = send.mock.calls[0][0];
    expect(msg.to).toBe("alici@example.invalid");
    expect(msg.text).toContain("Gönderen: Ali Veli");
    expect(msg.text).toContain("E-posta: ali@example.com");
    expect(msg.text).toContain(EVENT.message);
    expect(msg).not.toHaveProperty("replyTo");
  });

  it("skips sending silently when RPC returns null (blocked sender or closed profile)", async () => {
    mocks.callGetContactNotificationRecipient.mockResolvedValueOnce({ data: null, error: null });
    const send = vi.fn();

    await notifyContactRecipient(EVENT, { proof_key: KEY, sender: { send } });
    expect(send).not.toHaveBeenCalled();
  });

  it("swallows unexpected email errors without throwing", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.callGetContactNotificationRecipient.mockResolvedValueOnce({
      data: { email: "alici@example.invalid", name: "Ayşe", surname: "Yılmaz" },
      error: null,
    });
    const send = vi.fn().mockRejectedValueOnce(new Error("smtp down"));

    await expect(
      notifyContactRecipient(EVENT, { proof_key: KEY, sender: { send } }),
    ).resolves.toBeUndefined();
    errorSpy.mockRestore();
  });
});
