import { describe, expect, it } from "vitest";
import { clamp_to_limit, count_chars, is_timestamp, is_uuid, validate_collection } from "./schemas";

const PERIOD = "00000000-0000-4000-8000-0000000000b1";
const VALID = {
  title: "Sağlık ürünleri",
  description: "",
  kind: "theme",
  sprint_id: "",
  period_id: "",
};

function errors_of(values: Partial<typeof VALID>) {
  const result = validate_collection({ ...VALID, ...values });
  return result.ok ? {} : result.fieldErrors;
}

describe("validate_collection (AC-8.1.1-01)", () => {
  it("geçerli alanları kırpar; boş açıklama null olur", () => {
    expect(validate_collection({ ...VALID, title: "  Sağlık  ", description: "   " })).toEqual({
      ok: true,
      data: { title: "Sağlık", description: null, kind: "theme", sprint_id: null, period_id: null },
    });
  });

  it.each([
    ["", "Başlık gir."],
    ["   ", "Başlık gir."],
    ["ab", "Başlık en az 3 karakter olmalı, şu an 2."],
    ["a".repeat(81), "Başlık en fazla 80 karakter olabilir, şu an 81."],
  ])("başlık sınırı: %j", (title, message) => {
    expect(errors_of({ title })).toEqual({ title: message });
  });

  it("3 ve 80 karakter kabul edilir; emoji tek karakter sayılır", () => {
    expect(errors_of({ title: "abc" })).toEqual({});
    expect(errors_of({ title: "🚀".repeat(80) })).toEqual({});
  });

  it("kısa açıklama 200 karakteri aşamaz", () => {
    expect(errors_of({ description: "a".repeat(200) })).toEqual({});
    expect(errors_of({ description: "a".repeat(201) })).toHaveProperty("description");
  });

  it("tür sabit listeden olmalı", () => {
    expect(errors_of({ kind: "" })).toHaveProperty("kind");
    expect(errors_of({ kind: "toString" })).toHaveProperty("kind");
  });

  it("sprint ve dönem yalnız kendi türünde zorunludur, diğer türde yok sayılır", () => {
    expect(errors_of({ kind: "sprint" })).toEqual({ sprint_id: "Sprint seç." });
    expect(errors_of({ kind: "sprint", sprint_id: "1 or 1" })).toHaveProperty("sprint_id");
    expect(errors_of({ kind: "period", period_id: "x" })).toEqual({ period_id: "Dönem seç." });
    expect(
      validate_collection({ ...VALID, kind: "sprint", sprint_id: "4", period_id: PERIOD }),
    ).toMatchObject({ ok: true, data: { sprint_id: 4, period_id: null } });
    expect(
      validate_collection({ ...VALID, kind: "period", sprint_id: "4", period_id: PERIOD }),
    ).toMatchObject({ ok: true, data: { sprint_id: null, period_id: PERIOD } });
  });
});

describe("yardımcılar", () => {
  it("is_uuid ve is_timestamp biçimi denetler", () => {
    expect(is_uuid(PERIOD)).toBe(true);
    expect(is_uuid(`${PERIOD},x`)).toBe(false);
    expect(is_uuid(4)).toBe(false);
    expect(is_timestamp("2026-12-15T09:05:00.654321+00:00")).toBe(true);
    expect(is_timestamp("dün")).toBe(false);
  });

  it("clamp_to_limit kırpılmış uzunluğa göre keser", () => {
    expect(clamp_to_limit("abcdef", 3)).toBe("abc");
    expect(clamp_to_limit("abc ", 3)).toBe("abc ");
    expect(count_chars(" ab ")).toBe(2);
  });
});
