import { beforeEach, describe, expect, it, vi } from "vitest";
import { SHORT_DESCRIPTION_MIN_LENGTH } from "@/shared/product-rules/missing-info";
import { countMissingInfo } from "@/shared/product-rules/missing-info.server";
import { listProductsWithMissingInfo } from "./queries";
import { sprintCellState } from "./types";

const { createClient, requireProgramTeam, listStartedSprints, listPeriods, listUnitCategories } =
  vi.hoisted(() => ({
    createClient: vi.fn(),
    requireProgramTeam: vi.fn(),
    listStartedSprints: vi.fn(),
    listPeriods: vi.fn(),
    listUnitCategories: vi.fn(),
  }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/shared/sprints/queries", () => ({ listStartedSprints }));
vi.mock("@/shared/periods/queries", () => ({ listPeriods }));
vi.mock("@/shared/units/server", () => ({ listUnitCategories }));

const LONG_DESCRIPTION = "a".repeat(SHORT_DESCRIPTION_MIN_LENGTH);

const PERIOD = {
  id: "00000000-0000-4000-8000-0000000000b1",
  name: "2026 Güz",
  starts_on: "2026-09-01",
  ends_on: "2026-12-31",
  is_current: true,
};

const ACTIVE_TEAM = {
  id: "00000000-0000-4000-8000-0000000000a1",
  name: "Squad 03",
  is_active: true,
};
const PASSIVE_TEAM = {
  id: "00000000-0000-4000-8000-0000000000a2",
  name: "Eski Ekip",
  is_active: false,
};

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
const teamsQuery = {
  select: vi.fn().mockReturnThis(),
  order: vi.fn(),
};
const maturityQuery = {
  select: vi.fn().mockReturnThis(),
  order: vi.fn(),
};

const from = vi.fn((table: string) => {
  if (table === "products") return productsQuery;
  if (table === "product_images") return coversQuery;
  if (table === "teams") return teamsQuery;
  return maturityQuery;
});
const schema = vi.fn(() => ({ from }));

const BASE_PRODUCTS = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Sprint Ürünü",
    slug: "sprint-urunu",
    status: "published",
    source: "sprint_case",
    team_id: ACTIVE_TEAM.id,
    sprint_id: null,
    period_id: PERIOD.id,
    maturity: "beta",
    updated_at: "2026-12-10T10:00:00Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    name: "Pasif Ekip Ürünü",
    slug: "pasif-ekip-urunu",
    status: "published",
    source: "project",
    team_id: PASSIVE_TEAM.id,
    sprint_id: null,
    period_id: PERIOD.id,
    maturity: null,
    updated_at: "2026-12-09T10:00:00Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    name: "Ekipsiz Ürün",
    slug: "ekipsiz-urun",
    status: "draft",
    source: "project",
    team_id: null,
    sprint_id: null,
    period_id: PERIOD.id,
    maturity: "demo",
    updated_at: "2026-12-08T10:00:00Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000004",
    name: "Tam Ürün (sprint_case değil)",
    slug: "tam-urun",
    status: "published",
    source: "project",
    team_id: ACTIVE_TEAM.id,
    sprint_id: null,
    period_id: PERIOD.id,
    maturity: "live",
    updated_at: "2026-12-07T10:00:00Z",
  },
];
// Ortak tanımın içerik kuralları (T-172) için: Diğer olmayan kategori, yeterli açıklama, kapak var.
const SAMPLE_PRODUCTS = BASE_PRODUCTS.map((product) => ({
  ...product,
  category: "web",
  description: LONG_DESCRIPTION,
}));
const CATEGORIES = [
  { code: "web", label: "Web", unit: null, isActive: true },
  { code: "other_sw", label: "Diğer", unit: null, isActive: true },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireProgramTeam.mockResolvedValue(undefined);
  createClient.mockResolvedValue({ schema });

  productsQuery.range.mockResolvedValue({ data: SAMPLE_PRODUCTS, error: null });
  // Kapaklı ürünler: örnekler ve dönem testindeki ürün (…05); içerik testindeki ürün (…21) kapaksız.
  coversQuery.range.mockResolvedValue({
    data: [
      ...SAMPLE_PRODUCTS.map((product) => product.id),
      "00000000-0000-4000-8000-000000000005",
    ].map((product_id) => ({ product_id })),
    error: null,
  });
  listUnitCategories.mockResolvedValue({ ok: true, data: CATEGORIES });
  teamsQuery.order
    .mockReturnValueOnce(teamsQuery)
    .mockResolvedValueOnce({ data: [ACTIVE_TEAM, PASSIVE_TEAM], error: null });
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
  listPeriods.mockResolvedValue({ ok: true, data: [PERIOD] });
});

describe("listProductsWithMissingInfo · arama (CU-z8r3fee69f)", () => {
  it("q yokken or süzgeci uygulanmaz", async () => {
    await listProductsWithMissingInfo({});
    expect(productsQuery.or).not.toHaveBeenCalled();
  });
  it("q Türkçe uyumlu or süzgeci olarak gider", async () => {
    await listProductsWithMissingInfo({ q: "İstanbul" });
    expect(productsQuery.or).toHaveBeenCalledTimes(1);
    expect(productsQuery.or).toHaveBeenLastCalledWith(
      'name.imatch."[iIıİ]stanbul",slug.imatch."[iIıİ]stanbul"',
    );
  });
});

describe("listProductsWithMissingInfo", () => {
  it("eksik sprinti yalnızca sprint_case ürünlerinde sayar, toplam sayıyı ve pasif ekip olgunluk bayrağını doğru döner", async () => {
    const result = await listProductsWithMissingInfo();

    expect(requireProgramTeam).toHaveBeenCalledBefore(createClient);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    // 4. ürünün source'u 'project' olduğu için sprint_id: null eksik sayılmaz.
    expect(result.data.counts).toEqual({
      total: 3,
      team: 1,
      sprint: 1,
      period: 0,
      maturity: 1,
      category: 0,
      cover: 0,
      description: 0,
    });
    expect(result.data.filtered_count).toBe(3);
    expect(result.data.items.map((item) => item.id)).toEqual([
      SAMPLE_PRODUCTS[0].id,
      SAMPLE_PRODUCTS[1].id,
      SAMPLE_PRODUCTS[2].id,
    ]);

    const [sprintProduct, passiveProduct, noTeamProduct] = result.data.items;
    expect(sprintProduct).toMatchObject({
      missing_team: false,
      missing_sprint: true,
      missing_maturity: false,
      team_name: "Squad 03",
      team_is_active: true,
      can_assign_maturity: false,
    });
    expect(passiveProduct).toMatchObject({
      missing_team: false,
      missing_sprint: false,
      missing_maturity: true,
      team_name: "Eski Ekip",
      team_is_active: false,
      can_assign_maturity: true,
    });
    expect(noTeamProduct).toMatchObject({
      missing_team: true,
      missing_sprint: false,
      missing_maturity: false,
      team_name: null,
      team_is_active: null,
      can_assign_maturity: false,
    });

    // Aktif ve pasif ekiplerin tamamı is_active bilgisiyle döner.
    expect(result.data.teams).toEqual([ACTIVE_TEAM, PASSIVE_TEAM]);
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

    expect(result.data.counts).toEqual({
      total: 3,
      team: 1,
      sprint: 1,
      period: 0,
      maturity: 1,
      category: 0,
      cover: 0,
      description: 0,
    });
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

  it("products veya teams sorgusu hata verirse fail döner", async () => {
    productsQuery.range.mockResolvedValueOnce({ data: null, error: { message: "db error" } });

    await expect(listProductsWithMissingInfo()).resolves.toEqual({
      ok: false,
      error: "Eksik bilgili ürünler şu an yüklenemiyor.",
    });
  });

  describe("dönem (T-092 · AC-6.3.1-02)", () => {
    const NO_PERIOD = {
      ...SAMPLE_PRODUCTS[3],
      id: "00000000-0000-4000-8000-000000000005",
      name: "Dönemsiz Ürün",
      slug: "donemsiz-urun",
      period_id: null,
    };

    it("dönemi boş ürünleri sorguya katar, listeye düşürür ve ayrı sayar", async () => {
      productsQuery.range.mockResolvedValueOnce({
        data: [...SAMPLE_PRODUCTS, NO_PERIOD],
        error: null,
      });
      const result = await listProductsWithMissingInfo();

      expect(productsQuery.select.mock.calls[0][0]).toContain("period_id");
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.data.counts).toEqual({
        total: 4,
        team: 1,
        sprint: 1,
        period: 1,
        maturity: 1,
        category: 0,
        cover: 0,
        description: 0,
      });
      expect(result.data.items.at(-1)).toMatchObject({
        id: NO_PERIOD.id,
        missing_period: true,
        missing_team: false,
        missing_sprint: false,
        missing_maturity: false,
        period_id: null,
        period_name: null,
      });
      // Dönemi olan ürünlerde ad dönem listesinden gelir.
      expect(result.data.items[0]).toMatchObject({
        missing_period: false,
        period_name: "2026 Güz",
      });
      expect(result.data.periods).toEqual([PERIOD]);
    });

    it("Dönem filtresi yalnız dönemsiz ürünleri döner, toplamı korur", async () => {
      productsQuery.range.mockResolvedValueOnce({
        data: [...SAMPLE_PRODUCTS, NO_PERIOD],
        error: null,
      });
      const result = await listProductsWithMissingInfo({ field: "period" });

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.data.filtered_count).toBe(1);
      expect(result.data.items.map((item) => item.id)).toEqual([NO_PERIOD.id]);
      expect(result.data.counts.total).toBe(4);
    });

    it("dönem listesi okunamazsa liste yine döner, dönem adı boş kalır", async () => {
      listPeriods.mockResolvedValueOnce({ ok: false, error: "Dönem listesi şu an okunamadı." });
      const result = await listProductsWithMissingInfo();

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.data.periods).toEqual([]);
      expect(result.data.items[0]).toMatchObject({ missing_period: false, period_name: null });
    });
  });
  it("sprint sayacı, sprint filtresi ve tablodaki 'Eksik' hücreleri aynı kuraldan beslenir (T-169)", async () => {
    const base = SAMPLE_PRODUCTS[1];
    productsQuery.range.mockResolvedValue({
      data: [
        {
          ...base,
          id: "00000000-0000-4000-8000-000000000011",
          source: "sprint_case",
          sprint_id: null,
        },
        { ...base, id: "00000000-0000-4000-8000-000000000012", source: "project", sprint_id: null },
        { ...base, id: "00000000-0000-4000-8000-000000000013", source: null, sprint_id: null },
        {
          ...base,
          id: "00000000-0000-4000-8000-000000000014",
          source: "sprint_case",
          sprint_id: 99,
        },
        {
          ...base,
          id: "00000000-0000-4000-8000-000000000015",
          source: "sprint_case",
          sprint_id: 5,
        },
      ],
      error: null,
    });

    const all = await listProductsWithMissingInfo();
    expect(all.ok).toBe(true);
    if (!all.ok) return;

    expect(all.data.items.map(sprintCellState)).toEqual([
      "missing",
      "not_required",
      "no_source",
      "unknown",
      "assigned",
    ]);
    const missingInTable = all.data.items.filter((row) => sprintCellState(row) === "missing");
    expect(all.data.counts.sprint).toBe(1);
    expect(all.data.counts.sprint).toBe(missingInTable.length);
    // "Tümü" en az bir eksiği olan ürünleri sayar; kaynaksız ürün sprint nedeniyle eksik sayılmaz.
    expect(all.data.counts.total).toBe(all.data.items.length);
    expect(all.data.items.find((row) => row.source === null)?.missing_sprint).toBe(false);

    teamsQuery.order
      .mockReturnValueOnce(teamsQuery)
      .mockResolvedValueOnce({ data: [ACTIVE_TEAM, PASSIVE_TEAM], error: null });
    const filtered = await listProductsWithMissingInfo({ field: "sprint" });
    expect(filtered.ok).toBe(true);
    if (!filtered.ok) return;
    expect(filtered.data.items.map((row) => row.id)).toEqual(missingInTable.map((row) => row.id));
    expect(filtered.data.filtered_count).toBe(filtered.data.counts.sprint);
  });

  it("silinmiş ürünler dışarıda; kapsam varsayılanı bütün durumlar (taslak dahil)", async () => {
    const result = await listProductsWithMissingInfo();
    expect(productsQuery.eq).toHaveBeenCalledWith("is_deleted", false);
    expect(productsQuery.in).not.toHaveBeenCalled();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.items.find((item) => item.status === "draft")?.id).toBe(
      SAMPLE_PRODUCTS[2].id,
    );
  });
});

describe("listProductsWithMissingInfo · içerik eksikleri (T-172)", () => {
  const CONTENT_ONLY = {
    ...SAMPLE_PRODUCTS[3],
    id: "00000000-0000-4000-8000-000000000021",
    name: "Diğer kategorili kapaksız ürün",
    slug: "diger-kapaksiz",
    category: "other_sw",
    description: LONG_DESCRIPTION.slice(1),
  };

  beforeEach(() => {
    productsQuery.range.mockResolvedValue({
      data: [...SAMPLE_PRODUCTS, CONTENT_ONLY],
      error: null,
    });
  });

  it("kategori Diğer, kapak yok ve kısa açıklama sayılır; atanamaz satır seçilemez", async () => {
    const result = await listProductsWithMissingInfo();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.counts).toMatchObject({ total: 4, category: 1, cover: 1, description: 1 });
    const row = result.data.items.find((item) => item.id === CONTENT_ONLY.id);
    expect(row).toMatchObject({
      missing_category: true,
      missing_cover: true,
      missing_description: true,
      can_assign: false,
    });
    expect(result.data.items.find((item) => item.id === SAMPLE_PRODUCTS[0].id)?.can_assign).toBe(
      true,
    );
  });

  it.each(["category", "cover", "description"] as const)(
    "%s filtresi yalnız o eksiği olanları döner, toplamı korur",
    async (field) => {
      const result = await listProductsWithMissingInfo({ field });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.data.items.map((item) => item.id)).toEqual([CONTENT_ONLY.id]);
      expect(result.data.filtered_count).toBe(result.data.counts[field]);
      expect(result.data.counts.total).toBe(4);
    },
  );

  it("geçersiz field Tümü'nü gösterir", async () => {
    const result = await listProductsWithMissingInfo({ field: "kapak" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.filtered_count).toBe(result.data.counts.total);
  });

  it("kategori sözlüğü okunamazsa Diğer sessizce 0 görünmez, liste hata verir", async () => {
    listUnitCategories.mockResolvedValueOnce({ ok: false, error: "x" });
    await expect(listProductsWithMissingInfo()).resolves.toEqual({
      ok: false,
      error: "Eksik bilgili ürünler şu an yüklenemiyor.",
    });
  });

  it("eşitlik: panel sayaçları ortak countMissingInfo ile birebir aynıdır", async () => {
    const shared = await countMissingInfo();
    const panel = await listProductsWithMissingInfo();
    expect(shared.ok && panel.ok).toBe(true);
    if (!shared.ok || !panel.ok) return;
    expect(panel.data.counts).toEqual(shared.data);
  });
});
