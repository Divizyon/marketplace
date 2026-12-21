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
  MATURITY_REQUIRES_PASSIVE_TEAM,
} from "./types";

const PRODUCT_1 = "00000000-0000-4000-8000-000000000001";
const PRODUCT_2 = "00000000-0000-4000-8000-000000000002";
const TEAM_ID = "00000000-0000-4000-8000-0000000000aa";
const PERIOD_ID = "00000000-0000-4000-8000-0000000000b1";

describe("canAssignMaturity", () => {
  it("yalnızca pasif ekip (is_active: false) için true döner", () => {
    expect(canAssignMaturity({ is_active: false })).toBe(true);
    expect(canAssignMaturity({ is_active: true })).toBe(false);
    expect(canAssignMaturity(null)).toBe(false);
    expect(canAssignMaturity(undefined)).toBe(false);
  });
});

describe("formatFillMissingInfoResultMessage", () => {
  it("tüm 6 RPC sonuç kodu için boş olmayan Türkçe mesaj döner", () => {
    for (const code of FILL_MISSING_INFO_RESULT_CODES) {
      const message = formatFillMissingInfoResultMessage(code);
      expect(message.length).toBeGreaterThan(5);
    }
    expect(formatFillMissingInfoResultMessage("maturity_not_allowed")).toBe(
      MATURITY_REQUIRES_PASSIVE_TEAM,
    );
  });
});

describe("parseMissingInfoFilter", () => {
  it("geçerli alan filtrelerini kabul eder, geçersizleri null yapar", () => {
    expect(parseMissingInfoFilter({ field: "team" })).toEqual({ field: "team" });
    expect(parseMissingInfoFilter({ field: " SPRINT " })).toEqual({ field: "sprint" });
    expect(parseMissingInfoFilter({ field: "maturity" })).toEqual({ field: "maturity" });
    expect(parseMissingInfoFilter({ field: "period" })).toEqual({ field: "period" });
    expect(parseMissingInfoFilter({})).toEqual({ field: null });
    expect(parseMissingInfoFilter(null)).toEqual({ field: null });
  });
});

describe("parseFillMissingInfoInput", () => {
  it("geçerli tekli/toplu girdiyi normalize eder ve yinelenen ürün ID'lerini tekilleştirir", () => {
    const result = parseFillMissingInfoInput({
      product_ids: [` ${PRODUCT_1} `, PRODUCT_2, PRODUCT_1.toUpperCase()],
      team_id: ` ${TEAM_ID} `,
      sprint_id: "12",
      maturity: "beta",
    });

    expect(result).toEqual({
      ok: true,
      data: {
        product_ids: [PRODUCT_1, PRODUCT_2],
        team_id: TEAM_ID,
        sprint_id: 12,
        maturity: "beta",
        period_id: null,
      },
    });
  });

  it("yalnız dönem verilen girdiyi kabul eder (AC-5.2.3-01)", () => {
    expect(
      parseFillMissingInfoInput({
        product_ids: [PRODUCT_1, PRODUCT_2],
        period_id: ` ${PERIOD_ID} `,
      }),
    ).toEqual({
      ok: true,
      data: {
        product_ids: [PRODUCT_1, PRODUCT_2],
        team_id: null,
        sprint_id: null,
        maturity: null,
        period_id: PERIOD_ID,
      },
    });
  });

  it("geçersiz dönem seçimini reddeder", () => {
    expect(parseFillMissingInfoInput({ product_ids: [PRODUCT_1], period_id: "2026" })).toEqual({
      ok: false,
      error: "Dönem seçimi geçersiz.",
      fieldErrors: { period_id: "Dönem seçimi geçersiz." },
    });
  });

  it("hiç alan verilmezse reddeder", () => {
    expect(
      parseFillMissingInfoInput({
        product_ids: [PRODUCT_1],
        team_id: "",
        sprint_id: null,
        maturity: undefined,
        period_id: "",
      }),
    ).toEqual({
      ok: false,
      error: "En az bir alan seçilmelidir: ekip, sprint, dönem veya olgunluk.",
    });
  });

  it("boş ürün listesini veya geçersiz UUID'yi reddeder", () => {
    expect(parseFillMissingInfoInput({ product_ids: [], team_id: TEAM_ID })).toEqual({
      ok: false,
      error: "En az bir ürün seçilmelidir.",
      fieldErrors: { product_ids: "En az bir ürün seçilmelidir." },
    });

    expect(parseFillMissingInfoInput({ product_ids: ["not-a-uuid"], team_id: TEAM_ID })).toEqual({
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
    const result = parseFillMissingInfoInput({ product_ids: ids, team_id: TEAM_ID });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors?.product_ids).toContain("200");
    }
  });

  it("geçersiz ekip, sprint ve olgunluk alanlarını reddeder", () => {
    const result = parseFillMissingInfoInput({
      product_ids: [PRODUCT_1],
      team_id: "bad-uuid",
      sprint_id: -3,
      maturity: "published",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors).toEqual({
        team_id: "Ekip seçimi geçersiz.",
        sprint_id: "Sprint seçimi geçersiz.",
        maturity: "Olgunluk seviyesi geçersiz.",
      });
    }
  });
});

describe("parseMissingInfoFilter · q (CU-z8r3fee69f)", () => {
  it("q kırpılır, boşlukları teke iner; boşsa filtrede yer almaz", () => {
    expect(parseMissingInfoFilter({ field: "team", q: "  ıstanbul   x " })).toEqual({
      field: "team",
      q: "ıstanbul x",
    });
    expect(parseMissingInfoFilter({ q: "   " })).toEqual({ field: null });
  });
  it("q 64 harfe kesilir; dizi ya da sayı gelirse yok sayılır", () => {
    expect(parseMissingInfoFilter({ q: "ş".repeat(90) }).q).toHaveLength(64);
    expect(parseMissingInfoFilter({ q: 5 })).toEqual({ field: null });
  });
});

describe("parseMissingInfoFilter · yeni türler (T-172)", () => {
  it("kategori, kapak ve açıklama kabul edilir; geçersiz değer Tümü'dür", () => {
    expect(parseMissingInfoFilter({ field: "category" })).toEqual({ field: "category" });
    expect(parseMissingInfoFilter({ field: "Cover" })).toEqual({ field: "cover" });
    expect(parseMissingInfoFilter({ field: "description" })).toEqual({ field: "description" });
    expect(parseMissingInfoFilter({ field: "kapak" })).toEqual({ field: null });
  });
});
