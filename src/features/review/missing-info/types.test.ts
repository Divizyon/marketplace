import { describe, expect, it } from "vitest";
import { sprintCellState } from "./types";

describe("sprint hücresi (T-169)", () => {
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
