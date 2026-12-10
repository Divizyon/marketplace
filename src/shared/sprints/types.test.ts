import { describe, expect, it } from "vitest";
import { istanbulToday, type SprintRow, withSprintLabels } from "./types";

function row(id: number, name: string, iteration_name: string | null): SprintRow {
  return { id, name, iteration_name, starts_on: "2026-12-07", ends_on: "2026-12-13" };
}

describe("istanbulToday", () => {
  it("UTC 20:59 hâlâ aynı gün (Istanbul 23:59)", () => {
    expect(istanbulToday(new Date("2026-12-06T20:59:59Z"))).toBe("2026-12-06");
  });

  it("UTC 21:00 Istanbul'da ertesi günün başı", () => {
    expect(istanbulToday(new Date("2026-12-06T21:00:00Z"))).toBe("2026-12-07");
  });
});

describe("withSprintLabels", () => {
  it("ad tekse yalnız sprint adı", () => {
    const [a, b] = withSprintLabels([
      row(4, "Sprint 4", "İterasyon 4"),
      row(3, "Sprint 3", "İterasyon 3"),
    ]);
    expect(a.label).toBe("Sprint 4");
    expect(b.label).toBe("Sprint 3");
  });

  it("aynı ad birden fazlaysa iterasyon adı eklenir", () => {
    const labels = withSprintLabels([
      row(2, "Sprint 1", "İterasyon 2"),
      row(1, "Sprint 1", "İterasyon 1"),
      row(3, "Sprint 3", "İterasyon 3"),
    ]).map((s) => s.label);
    expect(labels).toEqual(["Sprint 1 · İterasyon 2", "Sprint 1 · İterasyon 1", "Sprint 3"]);
  });

  it("çakışmada iterasyon adı yoksa yalnız ad", () => {
    const labels = withSprintLabels([
      row(2, "Sprint 1", null),
      row(1, "Sprint 1", "İterasyon 1"),
    ]).map((s) => s.label);
    expect(labels).toEqual(["Sprint 1", "Sprint 1 · İterasyon 1"]);
  });

  it("sırayı korur, satır alanlarını aynen taşır", () => {
    const rows = [row(5, "Sprint 5", "İterasyon 5"), row(4, "Sprint 4", "İterasyon 4")];
    expect(withSprintLabels(rows).map((s) => s.id)).toEqual([5, 4]);
    expect(withSprintLabels(rows)[0]).toMatchObject(rows[0]);
  });
});
