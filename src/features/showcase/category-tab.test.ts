import { describe, expect, it } from "vitest";
import type { UnitCode } from "@/shared/units/units";
import { openingTab } from "./category-tab";

const ALL: UnitCode[] = ["yazilim", "yeni_medya", "animasyon"];

describe("openingTab", () => {
  it("adresteki sekme çerezden önce gelir", () => {
    expect(openingTab("animasyon", "yeni_medya", ALL)).toBe("animasyon");
  });

  it("geçersiz sekme yok sayılır", () => {
    expect(openingTab("bozuk", "yeni_medya", ALL)).toBe("yeni_medya");
    expect(openingTab("bozuk", null, ALL)).toBe("yazilim");
  });

  it("sekme yoksa birim, o da yoksa Yazılım", () => {
    expect(openingTab(null, "animasyon", ALL)).toBe("animasyon");
    expect(openingTab(null, null, ALL)).toBe("yazilim");
  });

  it("kategorisi olmayan birim atlanır", () => {
    expect(openingTab("animasyon", null, ["yazilim", "yeni_medya"])).toBe("yazilim");
    expect(openingTab(null, "yazilim", ["yeni_medya", "animasyon"])).toBe("yeni_medya");
    expect(openingTab("animasyon", null, [])).toBeUndefined();
  });
});
