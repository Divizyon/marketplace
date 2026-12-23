import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClient, canViewProgramPanel, requireProgramTeam, listUnitCategories } = vi.hoisted(
  () => ({
    createClient: vi.fn(),
    canViewProgramPanel: vi.fn(),
    requireProgramTeam: vi.fn(),
    listUnitCategories: vi.fn(),
  }),
);

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/auth/permissions", () => ({ canViewProgramPanel, requireProgramTeam }));
vi.mock("@/shared/units/server", () => ({ listUnitCategories }));

const { loadMissingInfo, toMissingRows } = await import("./missing-info");
const { countMissingInfo } = await import("@/shared/product-rules/missing-info.server");
const shared = await import("@/shared/product-rules/missing-info");
const { OTHER_CATEGORY_LABEL } = await import("./other-category");

// Sentetik veri (repo public).
const LONG = "a".repeat(shared.SHORT_DESCRIPTION_MIN_LENGTH);
const PRODUCTS = [
  { id: "a", status: "published", maturity: null, category: "web", description: LONG },
  { id: "b", status: "draft", maturity: null, category: "other_sw", description: "kısa" },
  { id: "c", status: "published", maturity: "demo", category: "web", description: LONG },
].map((p) => ({
  ...p,
  name: p.id,
  slug: p.id,
  source: "project",
  team_id: "t1",
  sprint_id: null,
  period_id: "p1",
  updated_at: "2026-12-10T10:00:00Z",
}));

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
  canViewProgramPanel.mockResolvedValue(true);
  requireProgramTeam.mockResolvedValue(undefined);
  createClient.mockResolvedValue({ schema: () => ({ from }) });
  productsQuery.range.mockResolvedValue({ data: PRODUCTS, error: null });
  coversQuery.range.mockResolvedValue({ data: [{ product_id: "a" }], error: null });
  listUnitCategories.mockResolvedValue({
    ok: true,
    data: [
      { code: "web", label: "Web", unit: null, isActive: true },
      { code: "other_sw", label: "Diğer", unit: null, isActive: true },
    ],
  });
});

describe("toMissingRows (T-172)", () => {
  it("yedi türü sabit sırada, sayı ve /review/missing-info?field= bağlantısıyla döner", () => {
    const rows = toMissingRows({
      total: 2,
      team: 0,
      sprint: 0,
      period: 0,
      maturity: 2,
      category: 1,
      cover: 2,
      description: 1,
    });
    expect(rows.map((row) => row.key)).toEqual([...shared.MISSING_INFO_KINDS]);
    expect(rows.find((row) => row.key === "maturity")).toEqual({
      key: "maturity",
      label: "Olgunluğu boş",
      count: 2,
      href: "/review/missing-info?field=maturity",
    });
    expect(rows.find((row) => row.key === "description")?.label).toBe(
      "Açıklaması kısa (300 karakterden az)",
    );
  });
});

describe("loadMissingInfo", () => {
  it("Program Ekibi değilse veri okunmadan null döner", async () => {
    canViewProgramPanel.mockResolvedValue(false);
    expect(await loadMissingInfo()).toBeNull();
    expect(createClient).not.toHaveBeenCalled();
  });

  it("eşitlik: kart sayıları ortak countMissingInfo ile birebir aynıdır (taslak dahil)", async () => {
    const card = await loadMissingInfo();
    const counts = await countMissingInfo();
    expect(card?.ok && counts.ok).toBe(true);
    if (!card?.ok || !counts.ok) return;
    for (const row of card.data) expect(row.count).toBe(counts.data[row.key]);
    // Taslak "b" kapsamda: olgunluğu boş iki ürün sayılır.
    expect(card.data.find((row) => row.key === "maturity")?.count).toBe(2);
  });

  it("sayaç okunamazsa hata kartta gösterilir", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    productsQuery.range.mockResolvedValueOnce({ data: null, error: { message: "db" } });
    const card = await loadMissingInfo();
    expect(card?.ok).toBe(false);
  });

  it("Diğer kategorisinin adı vitrinle aynıdır", () => {
    expect(shared.OTHER_CATEGORY_LABEL).toBe(OTHER_CATEGORY_LABEL);
  });
});
