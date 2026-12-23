import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const listPeriods = vi.fn();
const listPastPeriodProductIdsRpc = vi.fn();
const teamsResult = vi.fn();
const productsResult = vi.fn();
const orFilter = vi.fn();

function queryResult(table: string) {
  const result = table === "teams" ? teamsResult : productsResult;
  const query = {
    eq: () => query,
    neq: () => query,
    or: (filter: string) => {
      orFilter(filter);
      return query;
    },
    in: () => query,
    order: () => query,
    range: () => result(),
  };
  return query;
}

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    schema: () => ({
      from: (table: string) => ({
        select: () => queryResult(table),
      }),
    }),
  })),
}));
vi.mock("@/shared/periods/queries", () => ({
  listPeriods: (...a: unknown[]) => listPeriods(...a),
}));
vi.mock("@/shared/sprints/queries", () => ({
  listStartedSprints: vi.fn(),
}));
vi.mock("./rpc", () => ({
  listPastPeriodProductIdsRpc: (...a: unknown[]) => listPastPeriodProductIdsRpc(...a),
  isPastPeriodProductRpc: vi.fn(),
}));
import {
  PAST_DRAFTS_LOAD_ERROR,
  PAST_PRODUCTS_PERMISSION_ERROR,
  listManagedProducts,
  listPastProductDrafts,
} from "./queries";

describe("geçmiş dönem listeleri bayrağı RPC'den okur (T-086 · QA TS-F6.1-007/008)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    listPeriods.mockResolvedValue({ ok: true, data: [] });
    teamsResult.mockResolvedValue({
      data: [
        { id: "t-active", name: "Aktif Ekip", is_active: true },
        { id: "t-passive", name: "Pasif Ekip", is_active: false },
      ],
      error: null,
    });
    productsResult.mockResolvedValue({ data: [], error: null });
  });

  it("RPC hata verince taslak listesinde okunamadı mesajı döner", async () => {
    listPastPeriodProductIdsRpc.mockResolvedValue({
      data: null,
      error: { code: "PGRST000", message: "bağlantı hatası", hint: null },
    });

    await expect(listPastProductDrafts()).resolves.toEqual({
      ok: false,
      error: PAST_DRAFTS_LOAD_ERROR,
    });
  });

  it("RPC hata verince Yönettiğim Ürünler listesinde okunamadı mesajı döner", async () => {
    listPastPeriodProductIdsRpc.mockResolvedValue({
      data: null,
      error: { code: "PGRST000", message: "bağlantı hatası", hint: null },
    });

    await expect(listManagedProducts()).resolves.toEqual({
      ok: false,
      error: PAST_DRAFTS_LOAD_ERROR,
    });
  });

  it("RPC 42501 / past_product_create_required verince yetki mesajı döner", async () => {
    listPastPeriodProductIdsRpc.mockResolvedValue({
      data: null,
      error: {
        code: "42501",
        message: "geçmiş dönem ürünü yetkisi gerekli",
        hint: "past_product_create_required",
      },
    });

    await expect(listPastProductDrafts()).resolves.toEqual({
      ok: false,
      error: PAST_PRODUCTS_PERMISSION_ERROR,
    });
    await expect(listManagedProducts()).resolves.toEqual({
      ok: false,
      error: PAST_PRODUCTS_PERMISSION_ERROR,
    });
  });

  it("RPC'nin döndürdüğü ID'ler geçmiş dönem ürünü olarak işaretlenir", async () => {
    listPastPeriodProductIdsRpc.mockResolvedValue({ data: ["p-past"], error: null });
    productsResult.mockResolvedValue({
      data: [
        {
          id: "p-past",
          name: "Geçmiş Ürün",
          status: "published",
          period_id: null,
          team_id: "t-active",
          updated_at: "2026-12-14T10:00:00Z",
        },
        {
          id: "p-normal",
          name: "Normal Ürün",
          status: "published",
          period_id: null,
          team_id: "t-active",
          updated_at: "2026-12-14T09:00:00Z",
        },
      ],
      error: null,
    });

    const result = await listManagedProducts();

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.map((row) => [row.id, row.is_past_period])).toEqual([["p-past", true]]);
  });
});

describe("geçmiş dönem listeleri · arama (CU-z8r3fee69f)", () => {
  const PATTERN = 'name.imatch."[iIıİ]stanbul",slug.imatch."[iIıİ]stanbul"';

  beforeEach(() => {
    vi.clearAllMocks();
    listPeriods.mockResolvedValue({ ok: true, data: [] });
    teamsResult.mockResolvedValue({ data: [], error: null });
    productsResult.mockResolvedValue({ data: [], error: null });
    listPastPeriodProductIdsRpc.mockResolvedValue({ data: ["p-1"], error: null });
  });

  it("q yokken süzgeç eklenmez", async () => {
    await listPastProductDrafts();
    await listManagedProducts();
    expect(orFilter).not.toHaveBeenCalled();
  });

  it("taslaklarda ad ve slug sunucuda aranır", async () => {
    await listPastProductDrafts("İstanbul");
    expect(orFilter).toHaveBeenCalledExactlyOnceWith(PATTERN);
  });

  it("yönettiğim ürünlerde ad ve slug sunucuda aranır", async () => {
    await listManagedProducts("ıstanbul");
    expect(orFilter).toHaveBeenCalledExactlyOnceWith(PATTERN);
  });
});
