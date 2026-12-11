import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ schema: () => ({ rpc }) }),
}));

import { InvalidKeyError, rpc_data_source, to_authorization } from "./data-source";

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

describe("rpc_data_source (T-082)", () => {
  const TOKEN = "test-anahtar";

  it("AC-5.1.4-01: RPC'ye hash değil düz anahtar gider (p_token)", async () => {
    rpc.mockResolvedValue({ data: { total: 0, rows: [] }, error: null });
    await rpc_data_source.list_products(TOKEN, { since: null, limit: 10, offset: 0 });
    expect(rpc).toHaveBeenCalledWith("api_list_products", {
      p_token: TOKEN,
      p_since: null,
      p_limit: 10,
      p_offset: 0,
    });
  });

  it("AC-5.1.4-01: 28000 InvalidKeyError olur, diğer hatalar anahtarı içermez", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "28000", message: "invalid api key" } });
    await expect(rpc_data_source.get_product(TOKEN, "x")).rejects.toBeInstanceOf(InvalidKeyError);
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "db down" } });
    const error = await rpc_data_source.get_product(TOKEN, "x").catch((e: Error) => e);
    expect(error).not.toBeInstanceOf(InvalidKeyError);
    expect((error as Error).message).toBe("api_get_product: db down");
    expect((error as Error).message).not.toContain(TOKEN);
  });
});
