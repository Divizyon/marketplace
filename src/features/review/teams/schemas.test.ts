import { describe, expect, it } from "vitest";
import { normalizeTeamName, parseTeamForm } from "./schemas";

const PERIOD_A = "11111111-1111-4111-8111-111111111111";
const PERIOD_B = "22222222-2222-4222-8222-222222222222";

function makeForm(fields: { name?: string; is_active?: string; period_ids?: string[] }): FormData {
  const fd = new FormData();
  if (fields.name !== undefined) fd.set("name", fields.name);
  if (fields.is_active !== undefined) fd.set("is_active", fields.is_active);
  for (const pid of fields.period_ids ?? []) {
    fd.append("period_ids", pid);
  }
  return fd;
}

describe("normalizeTeamName", () => {
  it("büyük/küçük harf ve Türkçe karakter farkı gözetmeden aynı anahtarı üretir", () => {
    expect(normalizeTeamName("İzmir Takımı")).toBe("izmir takimi");
    expect(normalizeTeamName("IZMIR TAKIMI")).toBe("izmir takimi");
    expect(normalizeTeamName("  İSTANBUL  ")).toBe(normalizeTeamName("istanbul"));
  });

  it("QA Geçmiş Ekip varyasyonları ile Işık/isik için aynı anahtarı üretir (AC-6.2.2-01)", () => {
    const key = normalizeTeamName("QA Geçmiş Ekip");
    expect(key).toBe("qa gecmis ekip");
    expect(normalizeTeamName("qa gecmis ekip")).toBe(key);
    expect(normalizeTeamName("QA GEÇMİŞ EKİP")).toBe(key);
    expect(normalizeTeamName("  qa geçmiş ekip  ")).toBe(key);
    expect(normalizeTeamName("Işık")).toBe("isik");
    expect(normalizeTeamName("isik")).toBe("isik");
  });
});

describe("parseTeamForm", () => {
  it("geçerli ekip adı, durum ve çoklu dönem seçimini tekilleştirerek döner", () => {
    const res = parseTeamForm(
      makeForm({
        name: "  Squad 03  ",
        is_active: "true",
        period_ids: [PERIOD_A, PERIOD_B, PERIOD_A],
      }),
    );
    expect(res).toEqual({
      ok: true,
      data: { name: "Squad 03", is_active: true, period_ids: [PERIOD_A, PERIOD_B] },
    });
  });

  it("boş ekip adını reddeder", () => {
    const res = parseTeamForm(makeForm({ name: "   ", is_active: "false" }));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.fieldErrors.name).toBeTruthy();
  });

  it("geçersiz dönem UUID değerini reddeder", () => {
    const res = parseTeamForm(makeForm({ name: "Geçmiş Ekip", period_ids: ["not-a-uuid"] }));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.fieldErrors.period_ids).toBeTruthy();
  });
});
