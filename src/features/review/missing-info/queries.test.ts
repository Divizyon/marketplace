import { beforeEach, describe, expect, it, vi } from "vitest";
import { listProductsWithMissingInfo } from "./queries";
import { sprintCellState } from "./types";

const { createClient, requireProgramTeam, listStartedSprints, listPeriods } = vi.hoisted(() => ({
  createClient: vi.fn(),
  requireProgramTeam: vi.fn(),
  listStartedSprints: vi.fn(),
  listPeriods: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/shared/sprints/queries", () => ({ listStartedSprints }));
vi.mock("@/shared/periods/queries", () => ({ listPeriods }));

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
  or: vi.fn().mockReturnThis(),
  order: vi.fn(),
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
  if (table === "teams") return teamsQuery;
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

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireProgramTeam.mockResolvedValue(undefined);
  createClient.mockResolvedValue({ schema });

  productsQuery.order.mockResolvedValue({ data: SAMPLE_PRODUCTS, error: null });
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
  it("q yokken yalnız eksik bilgi süzgeci uygulanır", async () => {
    await listProductsWithMissingInfo({});
    expect(productsQuery.or).toHaveBeenCalledTimes(1);
  });
  it("q, eksik bilgi süzgecine ek ikinci or olarak Türkçe uyumlu gider", async () => {
    await listProductsWithMissingInfo({ q: "İstanbul" });
    expect(productsQuery.or).toHaveBeenCalledTimes(2);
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

    expect(result.data.counts).toEqual({ total: 3, team: 1, sprint: 1, period: 0, maturity: 1 });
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
    productsQuery.order.mockResolvedValueOnce({ data: null, error: { message: "db error" } });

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
      productsQuery.order.mockResolvedValueOnce({
        data: [...SAMPLE_PRODUCTS, NO_PERIOD],
        error: null,
      });
      const result = await listProductsWithMissingInfo();

      expect(productsQuery.select.mock.calls[0][0]).toContain("period_id");
      expect(productsQuery.or.mock.calls[0][0]).toContain("period_id.is.null");
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.data.counts).toEqual({ total: 4, team: 1, sprint: 1, period: 1, maturity: 1 });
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
      productsQuery.order.mockResolvedValueOnce({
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
    productsQuery.order.mockResolvedValue({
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

  it("sunucu filtresi sprint koşulunu sprint_case kaynağıyla kurar", async () => {
    await listProductsWithMissingInfo();
    expect(productsQuery.or).toHaveBeenCalledWith(
      "team_id.is.null,period_id.is.null,maturity.is.null,and(source.eq.sprint_case,sprint_id.is.null)",
    );
  });
});
