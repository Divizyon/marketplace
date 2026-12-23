import { describe, expect, it } from "vitest";
import {
  clamp_to_limit,
  count_chars,
  is_timestamp,
  is_uuid,
  validate_collection,
  validate_curator_note,
} from "./schemas";

const PERIOD = "00000000-0000-4000-8000-0000000000b1";
const VALID = {
  title: "Sağlık ürünleri",
  description: "",
  story_markdown: "",
  color_theme: "",
  area: "",
  kind: "theme",
  sprint_id: "",
  period_id: "",
};

function errors_of(values: Partial<typeof VALID>) {
  const result = validate_collection({ ...VALID, ...values });
  return result.ok ? {} : result.fieldErrors;
}

describe("validate_collection (AC-8.1.1-01)", () => {
  it("alan boş kalabilir; listedeki alan kaydedilir, listede olmayan reddedilir (T-137)", () => {
    const result = validate_collection({ ...VALID, area: "yeni_medya" });
    expect(result.ok && result.data.area).toBe("yeni_medya");
    expect(errors_of({ area: "" })).toEqual({});
    expect(errors_of({ area: "tasarim" })).toEqual({ area: "Listeden bir alan seç." });
  });

  it("geçerli alanları kırpar; boş açıklama null olur", () => {
    expect(validate_collection({ ...VALID, title: "  Sağlık  ", description: "   " })).toEqual({
      ok: true,
      data: {
        title: "Sağlık",
        description: null,
        story_markdown: null,
        color_theme: null,
        area: null,
        kind: "theme",
        sprint_id: null,
        period_id: null,
      },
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

describe("hikâye ve küratör notu sınırları (AC-8.1.3-01, -02)", () => {
  it("hikâye 1.500, not 160 karakteri aşamaz; sınırın kendisi kabul edilir", () => {
    expect(errors_of({ story_markdown: "a".repeat(1500) })).toEqual({});
    expect(errors_of({ story_markdown: "a".repeat(1501) })).toHaveProperty("story_markdown");
    expect(validate_curator_note("🚀".repeat(160)).ok).toBe(true);
    expect(validate_curator_note("a".repeat(161)).ok).toBe(false);
  });

  it("not kırpılır, boş not null olur", () => {
    expect(validate_curator_note("  Not ")).toEqual({ ok: true, note: "Not" });
    expect(validate_curator_note(" \n ")).toEqual({ ok: true, note: null });
  });
});
