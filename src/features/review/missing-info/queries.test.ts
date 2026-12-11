import { beforeEach, describe, expect, it, vi } from "vitest";
import { listProductsWithMissingInfo } from "./queries";

const { createClient, requireProgramTeam, listStartedSprints } = vi.hoisted(() => ({
  createClient: vi.fn(),
  requireProgramTeam: vi.fn(),
  listStartedSprints: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/shared/sprints/queries", () => ({ listStartedSprints }));

const productsQuery = {
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  or: vi.fn().mockReturnThis(),
  order: vi.fn(),
};
const maturityQuery = {
  select: vi.fn().mockReturnThis(),
  order: vi.fn(),
};

const from = vi.fn((table: string) => {
  if (table === "products") return productsQuery;
  return maturityQuery;
});
const schema = vi.fn(() => ({ from }));

const SAMPLE_PRODUCTS = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Sprint Ürünü",
    slug: "sprint-urunu",
    status: "published",
    source: "sprint_case",
    sprint_id: null,
    maturity: "beta",
    updated_at: "2026-12-10T10:00:00Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    name: "Olgunluksuz Ürün",
    slug: "olgunluksuz-urun",
    status: "published",
    source: "project",
    sprint_id: null,
    maturity: null,
    updated_at: "2026-12-09T10:00:00Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    name: "Tam Ürün (sprint_case değil)",
    slug: "tam-urun",
    status: "published",
    source: "project",
    sprint_id: null,
    maturity: "live",
    updated_at: "2026-12-07T10:00:00Z",
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireProgramTeam.mockResolvedValue(undefined);
  createClient.mockResolvedValue({ schema });

  productsQuery.order.mockResolvedValue({ data: SAMPLE_PRODUCTS, error: null });
  maturityQuery.order.mockResolvedValue({
    data: [
      { code: "demo", label: "Demo", description: "İlk çalışan sürüm" },
      { code: "live", label: "Yayında", description: "Gerçek kullanımda" },
    ],
    error: null,
  });
  listStartedSprints.mockResolvedValue({
    ok: true,
    data: [{ id: 5, name: "Sprint 5", iteration_name: "Dönem 1", label: "Sprint 5" }],
  });
});

describe("listProductsWithMissingInfo", () => {
  it("eksik sprinti yalnızca sprint_case ürünlerinde sayar, toplam sayıyı ve olgunluk bayrağını doğru döner", async () => {
    const result = await listProductsWithMissingInfo();

    expect(requireProgramTeam).toHaveBeenCalledBefore(createClient);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    // 3. ürünün source'u 'project' olduğu için sprint_id: null eksik sayılmaz.
    expect(result.data.counts).toEqual({
      total: 2,
      sprint: 1,
      maturity: 1,
    });
    expect(result.data.filtered_count).toBe(2);
    expect(result.data.items.map((item) => item.id)).toEqual([
      SAMPLE_PRODUCTS[0].id,
      SAMPLE_PRODUCTS[1].id,
    ]);

    const [sprintProduct, maturityProduct] = result.data.items;
    expect(sprintProduct).toMatchObject({
      missing_sprint: true,
      missing_maturity: false,
      can_assign_maturity: true,
    });
    expect(maturityProduct).toMatchObject({
      missing_sprint: false,
      missing_maturity: true,
      can_assign_maturity: true,
    });

    expect(result.data.sprints).toHaveLength(1);
    expect(result.data.maturity_levels).toEqual([
      { code: "demo", label: "Demo", description: "İlk çalışan sürüm" },
      { code: "live", label: "Yayında", description: "Gerçek kullanımda" },
    ]);
  });

  it("tür filtresi uygulandığında toplam sayımı korur ve yalnız eşleşen ürünleri döner", async () => {
    const result = await listProductsWithMissingInfo({ field: "sprint" });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.counts).toEqual({ total: 2, sprint: 1, maturity: 1 });
    expect(result.data.filtered_count).toBe(1);
    expect(result.data.items.map((item) => item.id)).toEqual([SAMPLE_PRODUCTS[0].id]);
  });

  it("yetki kontrolü düşerse DB'ye gitmez", async () => {
    requireProgramTeam.mockRejectedValue(new Error("Bu sayfa yalnızca Program Ekibine açıktır."));

    await expect(listProductsWithMissingInfo()).rejects.toThrow(
      "Bu sayfa yalnızca Program Ekibine açıktır.",
    );
    expect(createClient).not.toHaveBeenCalled();
  });

  it("products sorgusu hata verirse fail döner", async () => {
    productsQuery.order.mockResolvedValueOnce({ data: null, error: { message: "db error" } });

    await expect(listProductsWithMissingInfo()).resolves.toEqual({
      ok: false,
      error: "Eksik bilgili ürünler şu an yüklenemiyor.",
    });
  });
});
