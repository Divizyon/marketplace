import { beforeEach, describe, expect, it, vi } from "vitest";
import { listProductPeriods, periodHref } from "./periods";

vi.mock("server-only", () => ({}));

// Sentetik veri (repo public, gerçek kişi/ürün verisi kullanılmaz).
const P1 = "00000000-0000-4000-8000-000000000001";
const P2 = "00000000-0000-4000-8000-000000000002";
const P3 = "00000000-0000-4000-8000-000000000003";
const D1 = "10000000-0000-4000-8000-000000000001";
const D2 = "10000000-0000-4000-8000-000000000002";

type Result = { data: unknown; error: { message: string } | null };
type Call = { table: string; select: string; filters: unknown[][] };

let calls: Call[] = [];
let results: Record<string, Result> = {};

function makeBuilder(table: string) {
  const call: Call = { table, select: "", filters: [] };
  calls.push(call);
  const builder = {
    select(columns: string) {
      call.select = columns;
      return builder;
    },
    in(column: string, values: unknown[]) {
      call.filters.push(["in", column, values]);
      return builder;
    },
    not(column: string, op: string, value: unknown) {
      call.filters.push(["not", column, op, value]);
      return builder;
    },
    then(resolve: (value: Result) => unknown) {
      return Promise.resolve(results[table]).then(resolve);
    },
  };
  return builder;
}

const schema = vi.fn(() => ({ from: makeBuilder }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ schema }),
  createPublicClient: () => ({ schema }),
}));

beforeEach(() => {
  calls = [];
  results = {
    public_products: { data: [], error: null },
    public_periods: { data: [], error: null },
  };
  schema.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("periodHref", () => {
  it("vitrini yalnızca bu dönem seçili açar (AC-6.3.3-02)", () => {
    expect(periodHref(D1)).toBe(`/?period=${D1}#urunler`);
  });

  it("kimliği adreste kaçışlar", () => {
    expect(periodHref("a&b=c")).toBe("/?period=a%26b%3Dc#urunler");
  });
});

describe("listProductPeriods", () => {
  it("ürün yoksa sorgu atmaz", async () => {
    await expect(listProductPeriods([])).resolves.toEqual({ ok: true, data: new Map() });
    expect(schema).not.toHaveBeenCalled();
  });

  it("yalnızca herkese açık görünümlerden okur, dönemi olan ürünleri süzer", async () => {
    results.public_products = { data: [{ id: P1, period_id: D1 }], error: null };
    results.public_periods = { data: [{ id: D1, name: "2026 Güz" }], error: null };

    await listProductPeriods([P1, P2, P1]);

    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(calls).toEqual([
      {
        table: "public_products",
        select: "id, period_id",
        filters: [
          ["in", "id", [P1, P2]],
          ["not", "period_id", "is", null],
        ],
      },
      { table: "public_periods", select: "id, name", filters: [["in", "id", [D1]]] },
    ]);
  });

  it("dönem adını ve filtre adresini ürün kimliğine eşler; dönemsiz ürün haritada yoktur", async () => {
    results.public_products = {
      data: [
        { id: P1, period_id: D1 },
        { id: P2, period_id: D2 },
        { id: P3, period_id: D1 },
      ],
      error: null,
    };
    results.public_periods = {
      data: [
        { id: D1, name: " 2026 Güz " },
        { id: D2, name: "2025" },
      ],
      error: null,
    };

    const result = await listProductPeriods([P1, P2, P3, "dönemsiz"]);

    expect(result).toEqual({
      ok: true,
      data: new Map([
        [P1, { name: "2026 Güz", href: `/?period=${D1}#urunler` }],
        [P2, { name: "2025", href: `/?period=${D2}#urunler` }],
        [P3, { name: "2026 Güz", href: `/?period=${D1}#urunler` }],
      ]),
    });
  });

  it("hiçbir üründe dönem yoksa dönem görünümünü okumaz", async () => {
    results.public_products = { data: [{ id: P1, period_id: null }], error: null };

    await expect(listProductPeriods([P1])).resolves.toEqual({ ok: true, data: new Map() });
    expect(calls.map((c) => c.table)).toEqual(["public_products"]);
  });

  it("adı okunamayan (silinmiş ya da boş adlı) dönemde etiket çıkmaz", async () => {
    results.public_products = {
      data: [
        { id: P1, period_id: D1 },
        { id: P2, period_id: D2 },
      ],
      error: null,
    };
    results.public_periods = { data: [{ id: D2, name: "  " }], error: null };

    await expect(listProductPeriods([P1, P2])).resolves.toEqual({ ok: true, data: new Map() });
  });

  it("ürün sorgusu hatasında loglar ve fail döner", async () => {
    results.public_products = { data: null, error: { message: "permission denied" } };

    await expect(listProductPeriods([P1])).resolves.toEqual({
      ok: false,
      error: "Dönem bilgisi şu an okunamıyor.",
    });
    expect(console.error).toHaveBeenCalled();
  });

  it("dönem sorgusu hatasında loglar ve fail döner", async () => {
    results.public_products = { data: [{ id: P1, period_id: D1 }], error: null };
    results.public_periods = { data: null, error: { message: "permission denied" } };

    await expect(listProductPeriods([P1])).resolves.toEqual({
      ok: false,
      error: "Dönem bilgisi şu an okunamıyor.",
    });
    expect(console.error).toHaveBeenCalled();
  });
});
