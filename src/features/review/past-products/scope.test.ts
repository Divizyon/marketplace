import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const isPastPeriodProductRpc = vi.fn();
const productResult = vi.fn();
const teamResult = vi.fn();

vi.mock("./rpc", () => ({
  isPastPeriodProductRpc: (...a: unknown[]) => isPastPeriodProductRpc(...a),
}));
import { checkProductE6Scope } from "./scope";

function fakeClient() {
  return {
    schema: () => ({
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            maybeSingle: () => (table === "teams" ? teamResult() : productResult()),
          }),
        }),
      }),
    }),
  } as unknown as Parameters<typeof checkProductE6Scope>[0];
}

describe("checkProductE6Scope bayrağı is_past_period_product RPC'sinden okur (T-086)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    productResult.mockResolvedValue({
      data: { status: "published", is_deleted: false, team_id: "t-1" },
      error: null,
    });
    teamResult.mockResolvedValue({ data: { is_active: true }, error: null });
  });

  it("RPC true dönünce ürün geçmiş dönem ve Program Ekibi yönetiminde sayılır", async () => {
    isPastPeriodProductRpc.mockResolvedValue({ data: true, error: null });

    await expect(checkProductE6Scope(fakeClient(), "p-1")).resolves.toEqual({
      ok: true,
      status: "published",
      is_past_period: true,
      is_passive_team: false,
      is_program_managed: true,
    });
    expect(isPastPeriodProductRpc).toHaveBeenCalledWith(expect.anything(), "p-1");
  });

  it("RPC false dönünce ve ekip aktifken ürün kapsam dışında kalır", async () => {
    isPastPeriodProductRpc.mockResolvedValue({ data: false, error: null });

    await expect(checkProductE6Scope(fakeClient(), "p-1")).resolves.toEqual({
      ok: true,
      status: "published",
      is_past_period: false,
      is_passive_team: false,
      is_program_managed: false,
    });
  });

  it("RPC hata verince error sonucu döner", async () => {
    isPastPeriodProductRpc.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "permission denied", hint: null },
    });

    await expect(checkProductE6Scope(fakeClient(), "p-1")).resolves.toEqual({
      ok: false,
      reason: "error",
    });
  });
});
