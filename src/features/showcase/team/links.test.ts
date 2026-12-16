import { describe, expect, it } from "vitest";
import { parse_team_query, team_href } from "./links";
import type { TeamPeriod } from "./types";

const PERIOD = "10000000-0000-4000-8000-000000000001";
const EMPTY_PERIOD = "10000000-0000-4000-8000-000000000002";
const periods: TeamPeriod[] = [
  { id: PERIOD, name: "2026", ends_on: "2026-12-31", product_count: 2, member_count: 4 },
  { id: EMPTY_PERIOD, name: "2025", ends_on: "2025-12-31", product_count: 0, member_count: 3 },
];

describe("ekip sayfası adresi (AC-7.3.1-02)", () => {
  it("dönem ve sayfayı adreste tutar, varsayılanları yazmaz", () => {
    expect(team_href("cinar-ekibi")).toBe("/teams/cinar-ekibi");
    expect(team_href("cinar-ekibi", { period: PERIOD, page: 2 })).toBe(
      `/teams/cinar-ekibi?period=${PERIOD}&page=2`,
    );
  });

  it("ekibin ürünü olan dönemini ve geçerli sayfayı okur", () => {
    expect(parse_team_query({ period: PERIOD, page: "3" }, periods)).toEqual({
      period: PERIOD,
      page: 3,
    });
  });

  it("yabancı, ürünsüz ya da bozuk değerleri yok sayar", () => {
    for (const period of ["baska-donem", EMPTY_PERIOD, undefined]) {
      expect(parse_team_query({ period }, periods).period).toBeNull();
    }
    for (const page of ["0", "-1", "x", "1.5", undefined]) {
      expect(parse_team_query({ page }, periods).page).toBe(1);
    }
  });
});
