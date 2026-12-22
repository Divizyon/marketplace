import { describe, expect, it } from "vitest";
import {
  buildTimeline,
  NO_PERIOD_GROUP_KEY,
  type TimelineProduct,
  type TimelineRow,
} from "./timeline";

// Sentetik veri.
function product(id: string, overrides: Partial<TimelineProduct> = {}): TimelineProduct {
  return {
    product_id: id,
    slug: `urun-${id}`,
    name: `Ürün ${id}`,
    role_label: "Frontend",
    archived: false,
    icon_url: null,
    ...overrides,
  };
}

const BAHAR = {
  period_name: "2026 Bahar",
  period_starts_on: "2026-02-01",
  period_ends_on: "2026-06-30",
};
const GUZ = {
  period_name: "2026 Güz",
  period_starts_on: "2026-09-01",
  period_ends_on: "2026-12-31",
};
const NO_PERIOD = { period_name: null, period_starts_on: null, period_ends_on: null };

function row(product_id: string, overrides: Partial<TimelineRow>): TimelineRow {
  return {
    product_id,
    kind: "first_published",
    occurred_at: "2026-03-01T09:00:00Z",
    is_estimated: false,
    previous_maturity: null,
    new_maturity: null,
    previous_project_role: null,
    previous_role_label: null,
    project_role: null,
    role_label: null,
    ...BAHAR,
    ...overrides,
  };
}

describe("buildTimeline (T-112 · AC-7.1.2)", () => {
  it("dönemleri başlangıca göre yeniden eskiye sıralar; dönemsizler en sonda ayrı grupta", () => {
    const groups = buildTimeline(
      [row("g", { ...GUZ }), row("x", { ...NO_PERIOD }), row("b", { ...BAHAR })],
      [product("g"), product("x"), product("b")],
    );
    expect(groups.map((g) => g.period?.name ?? g.key)).toEqual([
      "2026 Güz",
      "2026 Bahar",
      NO_PERIOD_GROUP_KEY,
    ]);
    expect(groups[2]?.period).toBeNull();
  });

  it("dönemler gizliyse (period_* null) bütün ürünler dönemsiz gruptadır", () => {
    const groups = buildTimeline(
      [row("a", { ...NO_PERIOD }), row("b", { ...NO_PERIOD })],
      [product("a"), product("b")],
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]?.period).toBeNull();
    expect(groups[0]?.nodes.map((n) => n.product_id)).toEqual(["a", "b"]);
  });

  it("düğümde ilk yayın, tarih sıralı olgunluk adımları ve tahmini işaretleri", () => {
    const [group] = buildTimeline(
      [
        row("a", { kind: "maturity", new_maturity: "beta", occurred_at: "2026-04-01T09:00:00Z" }),
        row("a", {
          kind: "maturity",
          new_maturity: "demo",
          occurred_at: "2026-02-10T09:00:00Z",
          is_estimated: true,
        }),
        row("a", { kind: "first_published", occurred_at: "2026-03-05T09:00:00Z" }),
        row("a", {
          kind: "maturity",
          new_maturity: "bilinmeyen",
          occurred_at: "2026-05-01T09:00:00Z",
        }),
      ],
      [product("a")],
    );
    const node = group?.nodes[0];
    expect(node?.first_published_at).toBe("2026-03-05T09:00:00Z");
    expect(node?.maturity_steps).toEqual([
      { maturity: "demo", occurred_at: "2026-02-10T09:00:00Z", is_estimated: true },
      { maturity: "beta", occurred_at: "2026-04-01T09:00:00Z", is_estimated: false },
    ]);
  });

  it("rol değişimini etiketle, etiket yoksa rol koduyla verir; aynı rol atlanır", () => {
    const [group] = buildTimeline(
      [
        row("a", {
          kind: "role_changed",
          occurred_at: "2026-04-01T09:00:00Z",
          previous_role_label: "Frontend",
          role_label: "Ürün yöneticisi",
        }),
        row("a", {
          kind: "role_changed",
          occurred_at: "2026-03-01T09:00:00Z",
          previous_project_role: "designer",
          project_role: "frontend",
        }),
        row("a", {
          kind: "role_changed",
          occurred_at: "2026-05-01T09:00:00Z",
          previous_role_label: "Backend",
          role_label: "Backend",
        }),
      ],
      [product("a")],
    );
    expect(group?.nodes[0]?.role_changes).toEqual([
      { from: "designer", to: "frontend", occurred_at: "2026-03-01T09:00:00Z" },
      { from: "Frontend", to: "Ürün yöneticisi", occurred_at: "2026-04-01T09:00:00Z" },
    ]);
  });

  it("profilde listelenmeyen ürünü çizmez", () => {
    const groups = buildTimeline([row("a", {}), row("gizli", {})], [product("a")]);
    expect(groups.flatMap((g) => g.nodes.map((n) => n.product_id))).toEqual(["a"]);
  });

  it("grup içinde ilk yayını olan önce, yeniden eskiye; tarihsiz sonda", () => {
    const [group] = buildTimeline(
      [
        row("yeni", { occurred_at: "2026-05-01T09:00:00Z" }),
        row("tarihsiz", { kind: "maturity", new_maturity: "demo" }),
        row("eski", { occurred_at: "2026-02-15T09:00:00Z" }),
      ],
      [product("yeni"), product("tarihsiz"), product("eski")],
    );
    expect(group?.nodes.map((n) => n.product_id)).toEqual(["yeni", "eski", "tarihsiz"]);
  });

  it("güncel rol ve arşiv bilgisi profildeki üründen gelir", () => {
    const [group] = buildTimeline(
      [row("a", {})],
      [product("a", { role_label: "Backend", archived: true })],
    );
    expect(group?.nodes[0]).toMatchObject({
      role_label: "Backend",
      archived: true,
      slug: "urun-a",
    });
  });
});
