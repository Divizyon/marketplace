import { describe, expect, it } from "vitest";
import { buildProductHistorySummary } from "./history";

describe("buildProductHistorySummary (T-088)", () => {
  it("ekleyen, son düzenleyen ve en yeni üstte alan bazlı eski → yeni farklarını üretir", () => {
    const actors = new Map([
      ["u-1", "Emine Küçcük"],
      ["u-2", "Yankı Kılıç"],
    ]);

    const summary = buildProductHistorySummary(
      [
        {
          id: 10,
          action: "created",
          actor_id: "u-1",
          details: { past_period: true },
          created_at: "2026-12-10T09:00:00Z",
        },
        {
          id: 25,
          action: "product_updated",
          actor_id: "u-2",
          details: {
            changes: [
              { field: "name", from: "Eski Ad", to: "Yeni Ad" },
              { field: "team_id", from: null, to: "t-1" },
            ],
          },
          created_at: "2026-12-13T12:00:00Z",
        },
      ],
      actors,
    );

    expect(summary.created_by).toEqual({
      actor_id: "u-1",
      actor_name: "Emine Küçcük",
      at: "2026-12-10T09:00:00Z",
    });
    expect(summary.last_edited_by).toEqual({
      actor_id: "u-2",
      actor_name: "Yankı Kılıç",
      at: "2026-12-13T12:00:00Z",
    });
    expect(summary.entries[0]?.id).toBe(25);
    expect(summary.entries[0]?.changes).toEqual([
      { field: "name", field_label: "Ad", from: "Eski Ad", to: "Yeni Ad" },
      { field: "team_id", field_label: "Ekip", from: "—", to: "t-1" },
    ]);
  });

  it("yalnız archived satırında details.reason alanını düz metin olarak çıkarır (T-087)", () => {
    const actors = new Map([["u-1", "Emine Küçcük"]]);
    const summary = buildProductHistorySummary(
      [
        {
          id: 30,
          action: "unpublished",
          actor_id: "u-1",
          details: { reason: "Yayından kaldırma gerekçesi uzun metin" },
          created_at: "2026-12-14T10:00:00Z",
        },
        {
          id: 31,
          action: "archived",
          actor_id: "u-1",
          details: { reason: "  Artık kullanılmadığı için arşivlendi.  " },
          created_at: "2026-12-15T10:00:00Z",
        },
        {
          id: 32,
          action: "archived",
          actor_id: "u-1",
          details: null,
          created_at: "2026-12-16T10:00:00Z",
        },
      ],
      actors,
    );

    expect(summary.entries[0]?.reason).toBeNull();
    expect(summary.entries[1]?.reason).toBe("Artık kullanılmadığı için arşivlendi.");
    expect(summary.entries[2]?.reason).toBeNull();
  });
});
