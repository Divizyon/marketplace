import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const listPeriods = vi.fn();
const listTeamPeriodLinks = vi.fn();
const teamsResult = vi.fn();
const productsResult = vi.fn();
const orFilter = vi.fn();

function queryResult(table: string) {
  const result = table === "teams" ? teamsResult : productsResult;
  const query = {
    or: (filter: string) => {
      orFilter(filter);
      return query;
    },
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
vi.mock("./rpc", () => ({
  listTeamPeriodLinks: (...a: unknown[]) => listTeamPeriodLinks(...a),
}));
import { listReviewTeams } from "./queries";

describe("listReviewTeams (T-089)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listPeriods.mockResolvedValue({
      ok: true,
      data: [
        {
          id: "p-1",
          name: "2024 Güz",
          starts_on: "2024-09-01",
          ends_on: "2024-12-31",
          is_current: false,
        },
      ],
    });
    listTeamPeriodLinks.mockResolvedValue({
      data: [{ team_id: "t-deleted-only", period_id: "p-1" }],
      error: null,
    });
  });

  it("yalnız yumuşak silinmiş ürünü olan ekipte product_count 0, has_any_products true döner", async () => {
    teamsResult.mockResolvedValue({
      data: [
        {
          id: "t-deleted-only",
          name: "Eski Ekip",
          is_active: false,
          squad_id: null,
          updated_at: "2026-12-13T10:00:00Z",
        },
        {
          id: "t-empty",
          name: "Boş Ekip",
          is_active: false,
          squad_id: null,
          updated_at: "2026-12-13T10:00:00Z",
        },
      ],
      error: null,
    });
    productsResult.mockResolvedValue({
      data: [{ team_id: "t-deleted-only", is_deleted: true }],
      error: null,
    });

    const res = await listReviewTeams();
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const deleted_only = res.data.teams.find((t) => t.id === "t-deleted-only");
    const empty = res.data.teams.find((t) => t.id === "t-empty");

    expect(deleted_only?.product_count).toBe(0);
    expect(deleted_only?.has_any_products).toBe(true);
    expect(deleted_only?.periods).toEqual([{ id: "p-1", name: "2024 Güz" }]);
    expect(empty?.product_count).toBe(0);
    expect(empty?.has_any_products).toBe(false);
  });

  it("arama (CU-z8r3fee69f): q yokken süzgeç yok; q ekip adına Türkçe uyumlu imatch olarak gider", async () => {
    teamsResult.mockResolvedValue({ data: [], error: null });
    productsResult.mockResolvedValue({ data: [], error: null });

    await listReviewTeams();
    expect(orFilter).not.toHaveBeenCalled();

    await listReviewTeams("İzmir");
    expect(orFilter).toHaveBeenCalledExactlyOnceWith('name.imatch."[iIıİ]zm[iIıİ]r"');
  });
});
