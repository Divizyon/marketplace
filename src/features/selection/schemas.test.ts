import { describe, expect, it } from "vitest";
import {
  clampToLimit,
  countChars,
  isTimestamp,
  isValidDate,
  readSelectionForm,
  readSelectionUpdateForm,
  validateNote,
  validateSelection,
} from "./schemas";
import type { SelectionFormValues } from "./types";

const VALID: SelectionFormValues = {
  title: "Demo Günü seçkisi",
  description: "Sentetik açıklama.",
  event_date: "2027-01-15",
};

describe("validateSelection · alan sınırları (AC-4.1.1-02, AC-4.1.1-04 · TS-F4.1-003, TS-F4.1-004)", () => {
  it("geçerli değerleri kırpılmış biçimde döner", () => {
    expect(validateSelection({ ...VALID, title: "  Demo Günü  " })).toEqual({
      ok: true,
      data: { title: "Demo Günü", description: "Sentetik açıklama.", event_date: "2027-01-15" },
    });
  });

  it.each([
    ["", "Başlık gir."],
    ["   ", "Başlık gir."],
    ["ab", "Başlık en az 3 karakter olmalı, şu an 2."],
    [" ab ", "Başlık en az 3 karakter olmalı, şu an 2."],
    ["a".repeat(101), "Başlık en fazla 100 karakter olabilir, şu an 101."],
  ])("başlık %j reddedilir", (title, message) => {
    expect(validateSelection({ ...VALID, title })).toEqual({
      ok: false,
      fieldErrors: { title: message },
    });
  });

  it.each([["abc"], ["a".repeat(100)], ["İğü"]])("başlık %j sınırda kabul edilir", (title) => {
    expect(validateSelection({ ...VALID, title }).ok).toBe(true);
  });

  it("kısa açıklama 300 karakterde kabul, 301'de reddedilir", () => {
    expect(validateSelection({ ...VALID, description: "a".repeat(300) }).ok).toBe(true);
    expect(validateSelection({ ...VALID, description: "a".repeat(301) })).toEqual({
      ok: false,
      fieldErrors: { description: "Kısa açıklama en fazla 300 karakter olabilir, şu an 301." },
    });
  });

  it("boş kısa açıklama null olarak kaydedilir", () => {
    const result = validateSelection({ ...VALID, description: "  \n " });
    expect(result).toMatchObject({ ok: true, data: { description: null } });
  });

  it.each([
    ["", "Etkinlik tarihini seç."],
    ["15.01.2027", "Geçerli bir etkinlik tarihi seç."],
    ["2027-02-30", "Geçerli bir etkinlik tarihi seç."],
  ])("etkinlik tarihi %j reddedilir", (event_date, message) => {
    expect(validateSelection({ ...VALID, event_date })).toEqual({
      ok: false,
      fieldErrors: { event_date: message },
    });
  });

  it("birden çok hatalı alanı birlikte bildirir", () => {
    const result = validateSelection({ title: "a", description: "b".repeat(301), event_date: "" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(Object.keys(result.fieldErrors).sort()).toEqual([
        "description",
        "event_date",
        "title",
      ]);
    }
  });
});

describe("sayaç yardımcıları (AC-4.1.1-02)", () => {
  it("karakteri kırpılmış ve NFC hâliyle sayar", () => {
    expect(countChars("  abc  ")).toBe(3);
    expect(countChars("ü")).toBe(1);
  });

  it("sınırı aşan metni sondan keser", () => {
    expect(clampToLimit("abcdef", 3)).toBe("abc");
    expect(clampToLimit("  abcdef", 3)).toBe("  abc");
    expect(clampToLimit("abc", 3)).toBe("abc");
  });
});

describe("isValidDate ve readSelectionForm", () => {
  it("takvimde olmayan günleri reddeder", () => {
    expect(isValidDate("2028-02-29")).toBe(true);
    expect(isValidDate("2027-02-29")).toBe(false);
    expect(isValidDate("2027-13-01")).toBe(false);
  });

  it("form verisini olduğu gibi okur, eksik alanı boş metin sayar", () => {
    const fd = new FormData();
    fd.set("id", " 00000000-0000-4000-8000-000000000001 ");
    fd.set("title", " Başlık ");
    expect(readSelectionForm(fd)).toEqual({
      id: "00000000-0000-4000-8000-000000000001",
      values: { title: " Başlık ", description: "", event_date: "" },
    });
  });
});

describe("validateNote · not sınırı (AC-4.1.2-05 · TS-F4.1-014)", () => {
  it("düz metni kırpılmış biçimde döner", () => {
    expect(validateNote("  <b>Açılış</b> için  ")).toEqual({
      ok: true,
      note: "<b>Açılış</b> için",
    });
  });

  it("boş ya da yalnız boşluk notu silme sayar", () => {
    expect(validateNote("")).toEqual({ ok: true, note: null });
    expect(validateNote("   \n ")).toEqual({ ok: true, note: null });
  });

  it("500 karakteri kabul eder, 501'i reddeder", () => {
    expect(validateNote("ş".repeat(500))).toEqual({ ok: true, note: "ş".repeat(500) });
    expect(validateNote("ş".repeat(501))).toEqual({
      ok: false,
      error: "Not en fazla 500 karakter olabilir, şu an 501.",
    });
  });
});

describe("isTimestamp · sürüm bilgisi (AC-4.1.3-05)", () => {
  it("Postgres timestamptz metnini kabul eder", () => {
    expect(isTimestamp("2026-12-12T09:00:00.123456+00:00")).toBe(true);
    expect(isTimestamp("2026-12-12T09:00:00+03:00")).toBe(true);
    expect(isTimestamp("2026-12-12 09:00:00.1+00")).toBe(true);
    expect(isTimestamp("2026-12-12T09:00:00Z")).toBe(true);
  });

  it("saat dilimsiz, eksik ya da geçersiz değeri reddeder", () => {
    expect(isTimestamp("")).toBe(false);
    expect(isTimestamp("2026-12-12")).toBe(false);
    expect(isTimestamp("2026-12-12T09:00:00")).toBe(false);
    expect(isTimestamp("2026-13-45T09:00:00Z")).toBe(false);
    expect(isTimestamp("dün")).toBe(false);
  });
});

describe("readSelectionUpdateForm", () => {
  it("sürümü olduğu gibi (mikro saniyesiyle) okur", () => {
    const fd = new FormData();
    fd.set("id", " 00000000-0000-4000-8000-0000000000aa ");
    fd.set("updated_at", "2026-12-12T09:00:00.123456+00:00");
    fd.set("title", " Başlık ");
    expect(readSelectionUpdateForm(fd)).toEqual({
      id: "00000000-0000-4000-8000-0000000000aa",
      updated_at: "2026-12-12T09:00:00.123456+00:00",
      values: { title: " Başlık ", description: "", event_date: "" },
    });
  });
});
