import { describe, expect, it, vi } from "vitest";
import { createClient } from "@/lib/supabase/server";
import { list_collections } from "@/features/collection/list-queries";
import { list_selection_page } from "@/features/selection/queries";
import { parseSelectionListQuery } from "@/features/selection/list";
import { listPendingComments } from "@/features/review/comments/rpc";
import {
  listProductsWithMissingInfo,
  missing_info_filter,
} from "@/features/review/missing-info/queries";
import {
  listPastProductDrafts,
  listManagedProducts,
} from "@/features/review/past-products/queries";
import { listReviewPeriods } from "@/features/review/periods/queries";
import { list_published_products } from "@/features/review/queries";
import { listReviewQueue } from "@/features/review/queue-queries";
import { listReviewTeams } from "@/features/review/teams/queries";
import { review_counts } from "@/features/review/review_counts";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ id: "user" }) }));
vi.mock("@/shared/units/server", () => ({
  listUnitCategories: async () => ({ ok: true, data: [] }),
}));
vi.mock("@/shared/sprints/queries", () => ({
  listStartedSprints: async () => ({ ok: true, data: [] }),
}));
vi.mock("@/shared/periods/queries", () => ({ listPeriods: async () => ({ ok: true, data: [] }) }));

type Row = Record<string, unknown>;
function setup(failed = "", selection_total = 1) {
  const base = {
    team_id: "a",
    period_id: "p",
    maturity: "demo",
    source: "other",
    sprint_id: null,
    is_deleted: false,
    product_revisions: [],
    updated_at: "2026-01-01",
  };
  const rows: Record<string, Row[]> = {
    teams: [
      { id: "a", name: "A", is_active: true },
      { id: "b", name: "B", is_active: false },
      { id: "c", name: "C", is_active: true },
    ],
    products: [
      { ...base, id: "live", status: "published", team_id: "b" },
      { ...base, id: "new", status: "pending_review", team_id: null },
      { ...base, id: "past", status: "draft", period_id: null, maturity: null },
      { ...base, id: "case", status: "archived", source: "sprint_case", team_id: "b" },
      { ...base, id: "deleted", status: "published", is_deleted: true, team_id: null },
    ],
    product_revisions: [
      { id: "r", product_id: "live", status: "pending" },
      { id: "removed", product_id: "deleted", status: "pending" },
    ],
    collections: [{ id: "collection", kind: "theme", status: "draft", updated_at: "2026-01-01" }],
    list_periods: [{ id: "p" }],
    list_pending_product_comments: [{ id: "comment" }],
    list_selections: Array.from({ length: selection_total }, (_, id) => ({ id, status: "draft" })),
  };
  function query(name: string, args?: { p_offset: number; p_limit: number }) {
    let data = rows[name] ?? [];
    if (name === "list_selections" && args)
      data = data.slice(args.p_offset, args.p_offset + args.p_limit);
    return {
      get data() {
        return data;
      },
      get count() {
        return data.length;
      },
      error: name === failed ? {} : null,
      select() {
        return this;
      },
      order() {
        return this;
      },
      range() {
        return this;
      },
      limit() {
        return this;
      },
      maybeSingle() {
        return { data: null, error: null };
      },
      eq(field: string, value: unknown) {
        if (field === "products.is_deleted")
          data = data.filter((r) =>
            rows.products.some((p) => p.id === r.product_id && p.is_deleted === value),
          );
        else if (field === "teams.is_active")
          data = data.filter((r) =>
            rows.teams.some((t) => t.id === r.team_id && t.is_active === value),
          );
        else if (field !== "product_revisions.status")
          data = data.filter((r) => r[field] === value);
        return this;
      },
      neq(field: string, value: unknown) {
        data = data.filter((r) => r[field] !== value);
        return this;
      },
      in(field: string, ids: string[]) {
        data = data.filter((r) => ids.includes(String(r[field])));
        return this;
      },
      not(field: string, operator: string, values: string) {
        expect(operator).toBe("in");
        data = data.filter((r) => !values.slice(1, -1).split(",").includes(String(r[field])));
        return this;
      },
      or(filter: string) {
        expect(filter).toBe(missing_info_filter);
        data = data.filter(
          (r) =>
            r.team_id === null ||
            r.period_id === null ||
            r.maturity === null ||
            (r.source === "sprint_case" && r.sprint_id === null),
        );
        return this;
      },
    };
  }
  const rpc = vi.fn((name: string, args?: { p_offset: number; p_limit: number }) =>
    name === "list_past_period_product_ids"
      ? { range: () => ({ data: ["past", "live"], error: null }) }
      : query(name, args),
  );
  vi.mocked(createClient).mockResolvedValue({
    schema: () => ({ from: query, rpc }),
  } as unknown as Awaited<ReturnType<typeof createClient>>);
}

function unwrap<T>(result: { ok: true; data: T } | { ok: false }) {
  if (!result.ok) throw new Error("Liste okunamadı");
  return result.data;
}
describe("Program Ekibi sekme sayıları", () => {
  it("dokuz sayacı aynı veride filtresiz sayfa sorgularıyla karşılaştırır", async () => {
    setup();
    const counts = review_counts();
    const teams = unwrap(await listReviewTeams()).teams;
    const published = unwrap(await list_published_products());
    const missing = unwrap(await listProductsWithMissingInfo()).items;
    expect(teams).toHaveLength(3);
    expect(published).toHaveLength(1);
    expect(missing.map((row) => row.id)).toEqual(["new", "past", "case"]);
    expect(await counts.teams).toBe(teams.length);
    expect(await counts.published).toBe(published.length);
    expect(await counts.missing).toBe(missing.length);
    expect(await counts.queue).toBe(unwrap(await listReviewQueue()).items.length);
    expect(await counts.past).toBe(
      unwrap(await listPastProductDrafts()).length + unwrap(await listManagedProducts()).length,
    );
    expect(await counts.periods).toBe(unwrap(await listReviewPeriods()).length);
    expect(await counts.comments).toBe(unwrap(await listPendingComments()).length);
    expect(await counts.collections).toBe(
      unwrap(await list_collections({ statuses: [], kinds: [] })).length,
    );
    expect(await counts.selections).toBe(
      unwrap(await list_selection_page(parseSelectionListQuery({}))).length,
    );
  });
  it("seçki sayısını ilk yüz kayıtla sınırlamaz", async () => {
    setup("", 103);
    expect(await review_counts().selections).toBe(103);
  });
  it("revizyonlar okunamazsa eksik toplam göstermez", async () => {
    setup("product_revisions");
    const counts = review_counts();
    expect(await counts.queue).toBeNull();
    expect(await counts.teams).toBe(3);
  });
});
