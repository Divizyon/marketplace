import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { to_authorization } from "./data-source";

describe("to_authorization (T-082)", () => {
  it("AC-5.1.4-01: üç sonucu okur", () => {
    expect(to_authorization({ outcome: "unauthorized" })).toEqual({ outcome: "unauthorized" });
    expect(to_authorization({ outcome: "allowed", request_id: 1, rate_limit_error: null })).toEqual(
      { outcome: "allowed", request_id: 1, rate_limit_error: null },
    );
    expect(to_authorization({ outcome: "limited", request_id: 2, retry_after: 15 })).toEqual({
      outcome: "limited",
      request_id: 2,
      retry_after: 15,
    });
  });

  it("AC-5.1.4-01: beklenmeyen yanıtta istek geçmez (fail-closed)", () => {
    for (const bad of [
      null,
      {},
      { outcome: "allowed" },
      { outcome: "allowed", request_id: "1" },
      { outcome: "limited", request_id: 2, retry_after: 0 },
      { outcome: "ok", request_id: 3 },
    ]) {
      expect(() => to_authorization(bad), JSON.stringify(bad)).toThrow("unexpected response");
    }
  });
});
