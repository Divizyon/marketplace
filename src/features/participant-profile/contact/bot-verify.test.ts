import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { BOT_VERIFY_FAILED_MESSAGE, verifyTurnstileToken } from "./bot-verify";

describe("verifyTurnstileToken (T-115)", () => {
  it("fails closed when TURNSTILE_SECRET_KEY is missing", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn();

    const result = await verifyTurnstileToken("valid-token", {
      secret_key: undefined,
      fetch_fn: fetchMock as unknown as typeof fetch,
    });

    expect(result).toEqual({ ok: false, error: BOT_VERIFY_FAILED_MESSAGE });
    expect(fetchMock).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it("fails when token is empty", async () => {
    const fetchMock = vi.fn();
    const result = await verifyTurnstileToken("   ", {
      secret_key: "secret-key",
      fetch_fn: fetchMock as unknown as typeof fetch,
    });
    expect(result).toEqual({ ok: false, error: BOT_VERIFY_FAILED_MESSAGE });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("succeeds when Cloudflare siteverify returns success=true", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const result = await verifyTurnstileToken("tok-abc", {
      secret_key: "secret-key",
      fetch_fn: fetchMock as unknown as typeof fetch,
    });

    expect(result).toEqual({ ok: true, data: true });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("fails when Cloudflare siteverify returns success=false", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false }), { status: 200 }),
    );

    const result = await verifyTurnstileToken("bad-tok", {
      secret_key: "secret-key",
      fetch_fn: fetchMock as unknown as typeof fetch,
    });

    expect(result).toEqual({ ok: false, error: BOT_VERIFY_FAILED_MESSAGE });
  });
});
