import { describe, expect, it } from "vitest";
import { formatDate } from "./format";

describe("formatDate", () => {
  it("UTC zamanı İstanbul saatine göre gösterir", () => {
    // 22:30 UTC = ertesi gün 01:30 İstanbul → tarih bir gün ileri kayar
    expect(formatDate("2026-11-28T22:30:00Z")).toBe("29 Kas 2026");
  });
});
