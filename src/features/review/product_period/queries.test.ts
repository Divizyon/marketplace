import { beforeEach, describe, expect, it, vi } from "vitest";
import { get_product_period_assignment } from "./queries";
import { PERIOD_MESSAGES } from "./messages";

vi.mock("server-only", () => ({}));

const { requireProgramTeam, listPeriods, maybeSingle } = vi.hoisted(() => ({
  requireProgramTeam: vi.fn(),
  listPeriods: vi.fn(),
  maybeSingle: vi.fn(),
}));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/shared/periods/queries", () => ({ listPeriods }));

const query = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), maybeSingle };
const from = vi.fn(() => query);
const schema = vi.fn(() => ({ from }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ schema }) }));

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const UPDATED_AT = "2026-12-12T10:00:00.123456+00:00";
const PERIODS = [
  {
    id: "p-2026",
    name: "2026 Güz",
    starts_on: "2026-09-01",
    ends_on: "2026-12-31",
    is_current: true,
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireProgramTeam.mockResolvedValue(undefined);
  listPeriods.mockResolvedValue({ ok: true, data: PERIODS });
});

describe("get_product_period_assignment", () => {
  it("yetkiden sonra silinmemiş ürünün dönemini, sürümünü ve dönem listesini döner", async () => {
    maybeSingle.mockResolvedValue({
      data: { period_id: "p-2026", updated_at: UPDATED_AT },
      error: null,
    });
    await expect(get_product_period_assignment(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: { period_id: "p-2026", updated_at: UPDATED_AT, periods: PERIODS },
    });
    expect(requireProgramTeam).toHaveBeenCalledBefore(schema);
    expect(from).toHaveBeenCalledWith("products");
    expect(query.select).toHaveBeenCalledWith("period_id, updated_at");
    expect(query.eq).toHaveBeenCalledWith("id", PRODUCT_ID);
    expect(query.eq).toHaveBeenCalledWith("is_deleted", false);
  });

  it("ürün yoksa null", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(get_product_period_assignment(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: null,
    });
  });

  it("ürün ya da dönem listesi okunamazsa fail", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { message: "bağlantı yok" } });
    await expect(get_product_period_assignment(PRODUCT_ID)).resolves.toEqual({
      ok: false,
      error: PERIOD_MESSAGES.read_failed,
    });

    maybeSingle.mockResolvedValue({
      data: { period_id: null, updated_at: UPDATED_AT },
      error: null,
    });
    listPeriods.mockResolvedValue({ ok: false, error: "Dönem listesi şu an okunamadı." });
    await expect(get_product_period_assignment(PRODUCT_ID)).resolves.toMatchObject({ ok: false });
  });

  it("yetkisiz kullanıcıda okumaz", async () => {
    requireProgramTeam.mockRejectedValue(new Error("Program Ekibi"));
    await expect(get_product_period_assignment(PRODUCT_ID)).rejects.toThrow("Program Ekibi");
    expect(schema).not.toHaveBeenCalled();
  });
});
