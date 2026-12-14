import { describe, expect, it } from "vitest";
import { evaluatePastProductPublishChecklist } from "./checklist";

const COMPLETE = {
  name: "Geçmiş Ürün",
  summary: "Bu geçmiş dönem ürünü için yeterince uzun bir özet.",
  description: "Kısa açıklama (300 karakter altında, geçmiş üründe geçerli).",
  category: "productivity",
  platform: "web",
  source: "independent",
  slug: "gecmis-urun",
  sprint_id: null,
  period_id: "11111111-1111-4111-8111-111111111111",
  team_id: "22222222-2222-4222-8222-222222222222",
};

describe("evaluatePastProductPublishChecklist (T-086)", () => {
  it("300 karakter altı açıklamayla tüm zorunlu alanlar doluyken yayımlamaya hazır döner", () => {
    const res = evaluatePastProductPublishChecklist(COMPLETE);
    expect(res.ready).toBe(true);
    expect(res.missing).toHaveLength(0);
  });

  it("dönem ve ekip eksikse eksik listesinde gösterir", () => {
    const res = evaluatePastProductPublishChecklist({
      ...COMPLETE,
      period_id: null,
      team_id: null,
    });
    expect(res.ready).toBe(false);
    expect(res.missing.map((m) => m.field)).toEqual(["period_id", "team_id"]);
  });

  it("kaynak sprint_case iken sprint eksikliğini zorunlu olarak işaretler", () => {
    const res = evaluatePastProductPublishChecklist({
      ...COMPLETE,
      source: "sprint_case",
      sprint_id: null,
    });
    expect(res.ready).toBe(false);
    expect(res.missing.map((m) => m.field)).toContain("sprint_id");
  });
});
