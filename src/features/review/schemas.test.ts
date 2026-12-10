import { describe, expect, it } from "vitest";
import { parse_product_version, parse_unpublish_input } from "./schemas";

const PRODUCT_ID = "00000000-0000-4000-8000-000000000024";
const UPDATED_AT = "2026-12-05T10:00:00.123456+00:00";
const REASON = "12345678901234567890";

describe("yayından kaldırma doğrulaması", () => {
  it.each(["1234567890123456789", "  1234567890123456789 \n", " \n\t "])(
    "trim sonrası 20 karakterden kısa gerekçeyi reddeder (%j)",
    (reason) => {
      expect(parse_unpublish_input(PRODUCT_ID, UPDATED_AT, reason)).toEqual({
        ok: false,
        state: { fieldErrors: { reason: "Gerekçe en az 20 karakter olmalı." } },
      });
    },
  );

  it("20 karakteri kabul eder ve gerekçeyi kırpar, sürümün mikro saniyelerini korur", () => {
    expect(parse_unpublish_input(PRODUCT_ID, UPDATED_AT, ` \n${REASON} \t`)).toEqual({
      ok: true,
      data: { product_id: PRODUCT_ID, updated_at: UPDATED_AT, reason: REASON },
    });
  });

  it("Unicode karakterleri veritabanındaki gibi sayar", () => {
    expect(parse_unpublish_input(PRODUCT_ID, UPDATED_AT, "🌱".repeat(19)).ok).toBe(false);
    expect(parse_unpublish_input(PRODUCT_ID, UPDATED_AT, "🌱".repeat(20)).ok).toBe(true);
  });

  it("gerekçeye bir azami karakter sınırı uygulamaz", () => {
    expect(parse_unpublish_input(PRODUCT_ID, UPDATED_AT, REASON.repeat(1000)).ok).toBe(true);
  });

  it.each([
    ["ürün-yolu", UPDATED_AT],
    [PRODUCT_ID, "2026-12-05"],
  ])("geçersiz ürün kimliğini veya sürümü reddeder (%s, %s)", (product_id, updated_at) => {
    expect(parse_unpublish_input(product_id, updated_at, REASON)).toEqual({
      ok: false,
      state: { error: "İstek geçersiz. Sayfayı yenileyip tekrar deneyin." },
    });
  });
});

describe("parse_product_version", () => {
  it("geçerli id ve sürümü değiştirmeden döndürür", () => {
    expect(parse_product_version(PRODUCT_ID, UPDATED_AT)).toEqual({
      ok: true,
      data: { product_id: PRODUCT_ID, updated_at: UPDATED_AT },
    });
  });

  it.each([
    ["geçersiz", UPDATED_AT],
    [PRODUCT_ID, "dün"],
    [undefined, UPDATED_AT],
  ])("geçersiz girdiyi reddeder (%j, %j)", (id, version) => {
    expect(parse_product_version(id, version).ok).toBe(false);
  });
});
