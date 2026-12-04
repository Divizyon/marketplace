import { describe, expect, it } from "vitest";
import { getPageCount, isRejected, parseListParams } from "./my-products";

describe("parseListParams", () => {
  it("parametre yoksa filtresiz ilk sayfa", () => {
    expect(parseListParams({})).toEqual({ status: null, page: 1 });
  });

  it("geçerli durum ve sayfayı okur", () => {
    expect(parseListParams({ durum: "published", sayfa: "3" })).toEqual({
      status: "published",
      page: 3,
    });
  });

  it("geçersiz durum ve sayfayı varsayılana düşürür", () => {
    expect(parseListParams({ durum: "geri_cevrildi", sayfa: "0" })).toEqual({
      status: null,
      page: 1,
    });
    expect(parseListParams({ durum: "toString", sayfa: "abc" })).toEqual({ status: null, page: 1 });
    expect(parseListParams({ sayfa: "1.5" }).page).toBe(1);
  });

  it("tekrarlanan parametrede ilk değeri alır", () => {
    expect(parseListParams({ durum: ["draft", "published"] }).status).toBe("draft");
  });
});

describe("getPageCount", () => {
  it("20 ve altı tek sayfa, 21 iki sayfa", () => {
    expect(getPageCount(0)).toBe(1);
    expect(getPageCount(20)).toBe(1);
    expect(getPageCount(21)).toBe(2);
  });
});

describe("isRejected", () => {
  it("yalnızca taslak ve dolu gerekçede true", () => {
    expect(isRejected("draft", "Eksik açıklama")).toBe(true);
    expect(isRejected("draft", null)).toBe(false);
    expect(isRejected("draft", "  ")).toBe(false);
    expect(isRejected("published", "Eski gerekçe")).toBe(false);
  });
});
