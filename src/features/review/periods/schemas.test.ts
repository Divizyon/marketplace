import { describe, expect, it } from "vitest";
import { isValidDate, parsePeriodForm } from "./schemas";

function formData(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("isValidDate", () => {
  it("YYYY-MM-DD biçiminde takvimdeki günleri kabul eder", () => {
    expect(isValidDate("2025-01-01")).toBe(true);
    expect(isValidDate("2024-02-29")).toBe(true);
  });

  it("biçimi ya da takvimi bozuk tarihi reddeder", () => {
    expect(isValidDate("2025-02-30")).toBe(false);
    expect(isValidDate("2025-2-1")).toBe(false);
    expect(isValidDate("01.01.2025")).toBe(false);
    expect(isValidDate("")).toBe(false);
  });
});

describe("parsePeriodForm", () => {
  it("geçerli formu kırpılmış adla döndürür", () => {
    expect(
      parsePeriodForm(
        formData({ name: "  2025 Bahar  ", starts_on: "2025-02-01", ends_on: "2025-06-30" }),
      ),
    ).toEqual({
      ok: true,
      data: { name: "2025 Bahar", starts_on: "2025-02-01", ends_on: "2025-06-30" },
    });
  });

  it("geçmiş dönemi ve aynı gün başlayıp biten dönemi kabul eder", () => {
    const parsed = parsePeriodForm(
      formData({ name: "2019", starts_on: "2019-05-05", ends_on: "2019-05-05" }),
    );
    expect(parsed.ok).toBe(true);
  });

  it("ad boşsa ya da yalnız boşluksa hata verir", () => {
    const parsed = parsePeriodForm(
      formData({ name: "   ", starts_on: "2025-01-01", ends_on: "2025-12-31" }),
    );
    expect(parsed).toMatchObject({ ok: false, fieldErrors: { name: "Dönem adını yaz." } });
  });

  it("ad 50 karakteri aşarsa sayıyla hata verir; 50 karakter geçer", () => {
    const fifty = "a".repeat(50);
    expect(
      parsePeriodForm(formData({ name: fifty, starts_on: "2025-01-01", ends_on: "2025-01-02" })).ok,
    ).toBe(true);
    expect(
      parsePeriodForm(
        formData({ name: `${fifty}b`, starts_on: "2025-01-01", ends_on: "2025-01-02" }),
      ),
    ).toMatchObject({
      ok: false,
      fieldErrors: { name: "En fazla 50 karakter olmalı, şu an 51." },
    });
  });

  it("bitiş başlangıçtan önceyse bitiş alanına hata yazar", () => {
    expect(
      parsePeriodForm(formData({ name: "2025", starts_on: "2025-12-31", ends_on: "2025-01-01" })),
    ).toMatchObject({
      ok: false,
      fieldErrors: { ends_on: "Bitiş tarihi başlangıçtan önce olamaz." },
    });
  });

  it("eksik ve geçersiz tarihleri ayrı ayrı bildirir, girilenleri korur", () => {
    expect(
      parsePeriodForm(formData({ name: "2025", starts_on: "", ends_on: "2025-02-30" })),
    ).toEqual({
      ok: false,
      values: { name: "2025", starts_on: "", ends_on: "2025-02-30" },
      fieldErrors: {
        starts_on: "Başlangıç tarihini seç.",
        ends_on: "Geçerli bir tarih seç.",
      },
    });
  });

  it("alanlar hiç gelmezse boş kabul eder", () => {
    expect(parsePeriodForm(new FormData())).toMatchObject({
      ok: false,
      fieldErrors: {
        name: "Dönem adını yaz.",
        starts_on: "Başlangıç tarihini seç.",
        ends_on: "Bitiş tarihini seç.",
      },
    });
  });
});
