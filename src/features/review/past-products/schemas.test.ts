import { describe, expect, it } from "vitest";
import { parsePastProductForm } from "./schemas";

const PERIOD_ID = "11111111-1111-4111-8111-111111111111";
const TEAM_ID = "22222222-2222-4222-8222-222222222222";

function makeForm(entries: Record<string, string | string[]>): FormData {
  const fd = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    if (Array.isArray(value)) {
      for (const item of value) fd.append(key, item);
    } else {
      fd.set(key, value);
    }
  }
  return fd;
}

describe("parsePastProductForm (T-086)", () => {
  it("taslakta yalnızca ürün adıyla geçerli sonuç döner", () => {
    const res = parsePastProductForm(makeForm({ name: "  Geçmiş Uygulama  ", intent: "draft" }));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.intent).toBe("draft");
      expect(res.data.name).toBe("Geçmiş Uygulama");
      expect(res.data.description).toBeNull();
      expect(res.data.period_id).toBeNull();
      expect(res.data.team_id).toBeNull();
    }
  });

  it("boş adı reddeder", () => {
    const res = parsePastProductForm(makeForm({ name: "   " }));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.fieldErrors.name).toBeTruthy();
  });

  it("http video bağlantısını reddeder, yalnızca https kabul eder", () => {
    const bad = parsePastProductForm(
      makeForm({ name: "Ürün", video_url: "http://example.com/v" }),
    );
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.fieldErrors.video_url).toBeTruthy();

    const good = parsePastProductForm(
      makeForm({
        name: "Ürün",
        video_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        period_id: PERIOD_ID,
        team_id: TEAM_ID,
      }),
    );
    expect(good.ok).toBe(true);
  });

  it("kaynak sprint_case değilse sprint_id değerini temizler", () => {
    const res = parsePastProductForm(
      makeForm({ name: "Ürün", source: "partner_project", sprint_id: "42" }),
    );
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data.sprint_id).toBeNull();
  });
});
