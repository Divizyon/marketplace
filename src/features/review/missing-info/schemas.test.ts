import { describe, expect, it } from "vitest";
import {
  MAX_BULK_ASSIGN_PRODUCTS,
  parseFillMissingInfoInput,
  parseMissingInfoFilter,
} from "./schemas";
import {
  canAssignMaturity,
  FILL_MISSING_INFO_RESULT_CODES,
  formatFillMissingInfoResultMessage,
} from "./types";

const PRODUCT_1 = "00000000-0000-4000-8000-000000000001";
const PRODUCT_2 = "00000000-0000-4000-8000-000000000002";

describe("canAssignMaturity", () => {
  it("şimdilik her ürün için true döner", () => {
    expect(canAssignMaturity()).toBe(true);
  });
});

describe("formatFillMissingInfoResultMessage", () => {
  it("tüm 5 RPC sonuç kodu için boş olmayan Türkçe mesaj döner", () => {
    expect(FILL_MISSING_INFO_RESULT_CODES).toHaveLength(5);
    for (const code of FILL_MISSING_INFO_RESULT_CODES) {
      const message = formatFillMissingInfoResultMessage(code);
      expect(message.length).toBeGreaterThan(5);
    }
  });
});

describe("parseMissingInfoFilter", () => {
  it("geçerli alan filtrelerini kabul eder, geçersizleri null yapar", () => {
    expect(parseMissingInfoFilter({ field: " SPRINT " })).toEqual({ field: "sprint" });
    expect(parseMissingInfoFilter({ field: "maturity" })).toEqual({ field: "maturity" });
    expect(parseMissingInfoFilter({ field: "team" })).toEqual({ field: null });
    expect(parseMissingInfoFilter({ field: "period" })).toEqual({ field: null });
    expect(parseMissingInfoFilter({})).toEqual({ field: null });
    expect(parseMissingInfoFilter(null)).toEqual({ field: null });
  });
});

describe("parseFillMissingInfoInput", () => {
  it("geçerli tekli/toplu girdiyi normalize eder ve yinelenen ürün ID'lerini tekilleştirir", () => {
    const result = parseFillMissingInfoInput({
      product_ids: [` ${PRODUCT_1} `, PRODUCT_2, PRODUCT_1.toUpperCase()],
      sprint_id: "12",
      maturity: "beta",
    });

    expect(result).toEqual({
      ok: true,
      data: {
        product_ids: [PRODUCT_1, PRODUCT_2],
        sprint_id: 12,
        maturity: "beta",
      },
    });
  });

  it("hiç alan verilmezse reddeder", () => {
    expect(
      parseFillMissingInfoInput({
        product_ids: [PRODUCT_1],
        sprint_id: null,
        maturity: undefined,
      }),
    ).toEqual({
      ok: false,
      error: "En az bir alan seçilmelidir: sprint veya olgunluk.",
    });
  });

  it("boş ürün listesini veya geçersiz UUID'yi reddeder", () => {
    expect(parseFillMissingInfoInput({ product_ids: [], sprint_id: 5 })).toEqual({
      ok: false,
      error: "En az bir ürün seçilmelidir.",
      fieldErrors: { product_ids: "En az bir ürün seçilmelidir." },
    });

    expect(parseFillMissingInfoInput({ product_ids: ["not-a-uuid"], sprint_id: 5 })).toEqual({
      ok: false,
      error: "Seçilen ürünlerden biri geçersiz.",
      fieldErrors: { product_ids: "Seçilen ürünlerden biri geçersiz." },
    });
  });

  it("200'den fazla ürünü reddeder", () => {
    const ids = Array.from(
      { length: MAX_BULK_ASSIGN_PRODUCTS + 1 },
      (_, i) => `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
    );
    const result = parseFillMissingInfoInput({ product_ids: ids, sprint_id: 5 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors?.product_ids).toContain("200");
    }
  });

  it("geçersiz sprint ve olgunluk alanlarını reddeder", () => {
    const result = parseFillMissingInfoInput({
      product_ids: [PRODUCT_1],
      sprint_id: -3,
      maturity: "published",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors).toEqual({
        sprint_id: "Sprint seçimi geçersiz.",
        maturity: "Olgunluk seviyesi geçersiz.",
      });
    }
  });
});
