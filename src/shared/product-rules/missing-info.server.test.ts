import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClient, requireProgramTeam, listUnitCategories } = vi.hoisted(() => ({
  createClient: vi.fn(),
  requireProgramTeam: vi.fn(),
  listUnitCategories: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/shared/units/server", () => ({ listUnitCategories }));

const { PAGE_SIZE, countMissingInfo, loadMissingInfoProducts, readAllPages } =
  await import("./missing-info.server");
const { SHORT_DESCRIPTION_MIN_LENGTH } = await import("./missing-info");

// Sentetik veri (repo public).
const LONG = "a".repeat(SHORT_DESCRIPTION_MIN_LENGTH);
const product = (id: string, status: string, over: Record<string, unknown> = {}) => ({
  id,
  name: `Ürün ${id}`,
  slug: `urun-${id}`,
  status,
  source: "project",
  team_id: "t1",
  sprint_id: null,
  period_id: "p1",
  maturity: "demo",
  category: "web",
  description: LONG,
  updated_at: "2026-12-10T10:00:00Z",
  ...over,
});

const PRODUCTS = [
  product("a", "published", { maturity: null }),
  product("b", "draft", { maturity: null }),
  product("c", "pending_review", { category: "other_sw" }),
  product("d", "published"),
];

const productsQuery = {
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  in: vi.fn().mockReturnThis(),
  or: vi.fn().mockReturnThis(),
  order: vi.fn().mockReturnThis(),
  range: vi.fn(),
};
const coversQuery = {
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  order: vi.fn().mockReturnThis(),
  range: vi.fn(),
};
const from = vi.fn((table: string) => (table === "products" ? productsQuery : coversQuery));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireProgramTeam.mockResolvedValue(undefined);
  createClient.mockResolvedValue({ schema: () => ({ from }) });
  productsQuery.range.mockResolvedValue({ data: PRODUCTS, error: null });
  coversQuery.range.mockResolvedValue({
    data: ["a", "b", "c", "d"].map((product_id) => ({ product_id })),
    error: null,
  });
  listUnitCategories.mockResolvedValue({
    ok: true,
    data: [
      { code: "web", label: "Web", unit: null, isActive: true },
      { code: "other_sw", label: "Diğer", unit: null, isActive: true },
    ],
  });
});

describe("loadMissingInfoProducts · kapsam (T-172)", () => {
  it("varsayılan kapsam: silinmemiş bütün durumlar, taslak ve incelemedeki dahil", async () => {
    const result = await loadMissingInfoProducts();
    expect(productsQuery.eq).toHaveBeenCalledWith("is_deleted", false);
    expect(productsQuery.in).not.toHaveBeenCalled();
    expect(result.ok && result.data.map((p) => p.id)).toEqual(["a", "b", "c"]);
  });

  it("kapsam Yayında'ya daraltılırsa sorgu ve karar yalnız Yayında ürünleri sayar", async () => {
    const result = await countMissingInfo({ scope: { statuses: ["published"] } });
    expect(productsQuery.in).toHaveBeenCalledWith("status", ["published"]);
    // Sorgu süzgeci atlansa bile (mock bütün ürünleri döner) karar kapsamı uygular.
    expect(result).toEqual({
      ok: true,
      data: {
        total: 1,
        team: 0,
        sprint: 0,
        period: 0,
        maturity: 1,
        category: 0,
        cover: 0,
        description: 0,
      },
    });
  });
});

describe("countMissingInfo", () => {
  it("tür başına ve toplam sayıları döner", async () => {
    expect(await countMissingInfo()).toEqual({
      ok: true,
      data: {
        total: 3,
        team: 0,
        sprint: 0,
        period: 0,
        maturity: 2,
        category: 1,
        cover: 0,
        description: 0,
      },
    });
  });

  it("kapağı olmayan ürün kapak türünde sayılır", async () => {
    coversQuery.range.mockResolvedValueOnce({ data: [{ product_id: "a" }], error: null });
    const result = await countMissingInfo();
    expect(result.ok && result.data.cover).toBe(3);
  });

  it("yetki düşerse veritabanına gitmez", async () => {
    requireProgramTeam.mockRejectedValueOnce(
      new Error("Bu sayfa yalnızca Program Ekibine açıktır."),
    );
    await expect(countMissingInfo()).rejects.toThrow();
    expect(createClient).not.toHaveBeenCalled();
  });

  it("ürün, kapak ya da kategori okunamazsa hata döner", async () => {
    productsQuery.range.mockResolvedValueOnce({ data: null, error: { message: "db" } });
    expect((await countMissingInfo()).ok).toBe(false);
    coversQuery.range.mockResolvedValueOnce({ data: null, error: { message: "db" } });
    expect((await countMissingInfo()).ok).toBe(false);
    listUnitCategories.mockResolvedValueOnce({ ok: false, error: "x" });
    expect((await countMissingInfo()).ok).toBe(false);
  });
});

describe("sayfalı okuma (Supabase 1.000 satır sınırı)", () => {
  it("ürünler ve kapaklar 1.000'erli sayfalarla sonuna kadar okunur", async () => {
    const many = Array.from({ length: PAGE_SIZE + 1 }, (_, index) =>
      product(`p${index}`, "draft", { maturity: null }),
    );
    productsQuery.range
      .mockResolvedValueOnce({ data: many.slice(0, PAGE_SIZE), error: null })
      .mockResolvedValueOnce({ data: many.slice(PAGE_SIZE), error: null });
    // Kapaklar: ilk sayfa dolu (1.000), ikinci sayfa son ürünün kapağı.
    coversQuery.range
      .mockResolvedValueOnce({
        data: many.slice(0, PAGE_SIZE).map((p) => ({ product_id: p.id })),
        error: null,
      })
      .mockResolvedValueOnce({ data: [{ product_id: many[PAGE_SIZE].id }], error: null });

    const result = await countMissingInfo();

    expect(productsQuery.range.mock.calls).toEqual([
      [0, PAGE_SIZE - 1],
      [PAGE_SIZE, 2 * PAGE_SIZE - 1],
    ]);
    expect(coversQuery.range.mock.calls).toEqual([
      [0, PAGE_SIZE - 1],
      [PAGE_SIZE, 2 * PAGE_SIZE - 1],
    ]);
    expect(productsQuery.order).toHaveBeenCalledWith("id", { ascending: true });
    expect(result.ok && result.data).toMatchObject({
      total: PAGE_SIZE + 1,
      maturity: PAGE_SIZE + 1,
      cover: 0,
    });
  });

  it("ikinci sayfada hata olursa sonuç hata döner", async () => {
    productsQuery.range
      .mockResolvedValueOnce({
        data: Array.from({ length: PAGE_SIZE }, (_, i) => product(`e${i}`, "draft")),
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: { message: "db" } });
    expect((await countMissingInfo()).ok).toBe(false);
  });

  it("readAllPages kısa sayfada durur", async () => {
    const page = vi.fn().mockResolvedValueOnce({ data: [1, 2], error: null });
    expect(await readAllPages(page)).toEqual({ data: [1, 2], error: null });
    expect(page).toHaveBeenCalledTimes(1);
  });
});
