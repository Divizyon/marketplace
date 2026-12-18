import { beforeEach, describe, expect, it, vi } from "vitest";
import { getProductPeriod } from "./queries";

vi.mock("server-only", () => ({}));

// Dönem listesi (T-093) `shared/periods`'tan gelir; burada taklit edilir.
const listPeriods = vi.fn();
vi.mock("@/shared/periods/queries", () => ({
  listPeriods: (...args: unknown[]) => listPeriods(...args),
}));

// Zincirlenebilir sorgu taklidi: `maybeSingle` tabloya göre sonucu çözer.
const results: Record<string, unknown[]> = { products: [], public_periods: [] };
type Query = {
  select: (columns: string) => Query;
  eq: (column: string, value: unknown) => Query;
  maybeSingle: () => Promise<unknown>;
};
const calls: { table: string; method: string; args: unknown[] }[] = [];
function queryFor(table: string): Query {
  const q: Query = {
    select: (...args) => (calls.push({ table, method: "select", args }), q),
    eq: (...args) => (calls.push({ table, method: "eq", args }), q),
    maybeSingle: async () => results[table].shift(),
  };
  return q;
}
const from = vi.fn((table: string) => queryFor(table));
const schema = vi.fn(() => ({ from }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ schema }) }));

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const PERIOD_ID = "00000000-0000-4000-8000-0000000000aa";

const period = (name: string, is_current: boolean) => ({
  id: `${name}-id`,
  name,
  starts_on: "2026-09-01",
  ends_on: "2026-12-31",
  is_current,
});

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  results.products = [];
  results.public_periods = [];
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("getProductPeriod · yeni ürün (AC-6.3.1-01/02)", () => {
  it("Güncel Dönem'in adını döner; ürün tablosunu okumaz", async () => {
    listPeriods.mockResolvedValue({
      ok: true,
      data: [period("2027 Bahar", false), period("2026 Güz", true)],
    });
    await expect(getProductPeriod(null)).resolves.toEqual({ kind: "new", current: "2026 Güz" });
    expect(from).not.toHaveBeenCalled();
  });

  it("bugüne denk gelen dönem yoksa current null", async () => {
    listPeriods.mockResolvedValue({ ok: true, data: [period("2025", false)] });
    await expect(getProductPeriod(null)).resolves.toEqual({ kind: "new", current: null });
  });

  it("liste okunamazsa error", async () => {
    listPeriods.mockResolvedValue({ ok: false, error: "Dönem listesi şu an okunamadı." });
    await expect(getProductPeriod(null)).resolves.toEqual({ kind: "error" });
  });
});

describe("getProductPeriod · kayıtlı ürün", () => {
  it("products.period_id'yi silinmemiş üründen okur, adı public_periods'tan çözer", async () => {
    results.products.push({ data: { period_id: PERIOD_ID }, error: null });
    results.public_periods.push({ data: { name: "2026 Güz" }, error: null });

    await expect(getProductPeriod(PRODUCT_ID)).resolves.toEqual({
      kind: "assigned",
      name: "2026 Güz",
    });
    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(calls).toEqual([
      { table: "products", method: "select", args: ["period_id"] },
      { table: "products", method: "eq", args: ["id", PRODUCT_ID] },
      { table: "products", method: "eq", args: ["is_deleted", false] },
      { table: "public_periods", method: "select", args: ["name"] },
      { table: "public_periods", method: "eq", args: ["id", PERIOD_ID] },
    ]);
    expect(listPeriods).not.toHaveBeenCalled();
  });

  it("dönemi boş ürün unassigned (eksik bilgi); dönem tablosu okunmaz", async () => {
    results.products.push({ data: { period_id: null }, error: null });
    await expect(getProductPeriod(PRODUCT_ID)).resolves.toEqual({ kind: "unassigned" });
    expect(from).not.toHaveBeenCalledWith("public_periods");
  });

  it("ürün bulunamazsa unassigned", async () => {
    results.products.push({ data: null, error: null });
    await expect(getProductPeriod(PRODUCT_ID)).resolves.toEqual({ kind: "unassigned" });
  });

  it("dönem public_periods'ta yoksa (silinmiş) unassigned", async () => {
    results.products.push({ data: { period_id: PERIOD_ID }, error: null });
    results.public_periods.push({ data: null, error: null });
    await expect(getProductPeriod(PRODUCT_ID)).resolves.toEqual({ kind: "unassigned" });
  });

  it("ürün ya da dönem okunamazsa error; iç hata loglanır", async () => {
    results.products.push({ data: null, error: { message: "bağlantı yok" } });
    await expect(getProductPeriod(PRODUCT_ID)).resolves.toEqual({ kind: "error" });

    results.products.push({ data: { period_id: PERIOD_ID }, error: null });
    results.public_periods.push({ data: null, error: { message: "bağlantı yok" } });
    await expect(getProductPeriod(PRODUCT_ID)).resolves.toEqual({ kind: "error" });
    expect(console.error).toHaveBeenCalledTimes(2);
  });
});
