import { describe, expect, it } from "vitest";
import { buildSelections, buildUnitQueues, countUpcoming } from "./program-profile";

const row = (id: string, status: string, event_date: string, count = 0) => ({
  id,
  title: id,
  status,
  event_date,
  selection_products: Array.from({ length: count }),
});

describe("buildSelections", () => {
  it("ürünleri sayar, bilinmeyen durumu atlar", () => {
    const result = buildSelections([
      row("a", "draft", "2027-01-16", 3),
      row("b", "x", "2027-01-16"),
    ]);
    expect(result).toEqual([
      { id: "a", title: "a", status: "draft", event_date: "2027-01-16", product_count: 3 },
    ]);
  });
});

describe("countUpcoming", () => {
  it("bugünü sayar; geçmişi, kapalıyı ve arşivi saymaz", () => {
    const selections = buildSelections([
      row("bugün", "published", "2026-12-23"),
      row("ileri", "draft", "2027-02-05"),
      row("geçmiş", "published", "2026-12-22"),
      row("kapalı", "closed", "2027-02-05"),
      row("arşiv", "archived", "2027-02-05"),
    ]);
    expect(countUpcoming(selections, "2026-12-23")).toBe(2);
  });
});

describe("buildUnitQueues", () => {
  it("başvuru ve güncellemeyi birlikte sayar; kategorisiz ürünü hiçbir birime yazmaz", () => {
    const result = buildUnitQueues(
      [
        { category: "oyun", status: "published" },
        { category: "oyun", status: "pending_review" },
        { category: "film", status: "published" },
        { category: null, status: "pending_review" },
      ],
      ["oyun", null],
      new Map([
        ["oyun", "yazilim"],
        ["film", "animasyon"],
      ]),
    );
    expect(result).toEqual([
      { unit: "yazilim", published: 1, waiting: 2 },
      { unit: "yeni_medya", published: 0, waiting: 0 },
      { unit: "animasyon", published: 1, waiting: 0 },
    ]);
  });
});
