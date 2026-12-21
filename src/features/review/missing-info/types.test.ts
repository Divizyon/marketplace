import { describe, expect, it } from "vitest";
import { isSprintMissing, sprintCellState, sprintRequirement } from "./types";

describe("sprint kuralı (T-169)", () => {
  it("sprint yalnız kaynak sprint_case iken zorunludur", () => {
    expect(sprintRequirement("sprint_case")).toBe("required");
    expect(sprintRequirement("project")).toBe("not_required");
    expect(sprintRequirement("partner_project")).toBe("not_required");
    expect(sprintRequirement(null)).toBe("no_source");
    expect(sprintRequirement("  ")).toBe("no_source");
  });

  it("eksik sprint yalnız sprint_case ve boş sprint_id birlikteyken sayılır", () => {
    expect(isSprintMissing("sprint_case", null)).toBe(true);
    expect(isSprintMissing("sprint_case", 4)).toBe(false);
    expect(isSprintMissing("project", null)).toBe(false);
    expect(isSprintMissing(null, null)).toBe(false);
  });

  it("hücre durumu: Eksik, etiket, —, Gerekmiyor, Kaynak seçilmedi", () => {
    expect(sprintCellState({ source: "sprint_case", sprint_id: null, sprint_label: null })).toBe(
      "missing",
    );
    expect(sprintCellState({ source: "sprint_case", sprint_id: 4, sprint_label: "Sprint 4" })).toBe(
      "assigned",
    );
    expect(sprintCellState({ source: "sprint_case", sprint_id: 99, sprint_label: null })).toBe(
      "unknown",
    );
    expect(sprintCellState({ source: "project", sprint_id: null, sprint_label: null })).toBe(
      "not_required",
    );
    expect(sprintCellState({ source: null, sprint_id: null, sprint_label: null })).toBe(
      "no_source",
    );
  });
});
