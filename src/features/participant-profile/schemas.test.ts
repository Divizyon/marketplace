import { describe, expect, it } from "vitest";
import {
  parseFeaturedProducts,
  parseProductHidden,
  parseProfileSection,
  parseProfileVisibility,
  PROFILE_SECTIONS,
} from "./schemas";

function fd(value?: string): FormData {
  const form_data = new FormData();
  if (value !== undefined) form_data.set("is_public", value);
  return form_data;
}

describe("parseProfileVisibility (T-109)", () => {
  it("yalnız 'true' ve 'false' kabul edilir", () => {
    expect(parseProfileVisibility(fd("true"))).toEqual({ ok: true, is_public: true });
    expect(parseProfileVisibility(fd("false"))).toEqual({ ok: true, is_public: false });
  });

  it.each(["", "on", "1", "TRUE", "yes"])("'%s' reddedilir", (value) => {
    expect(parseProfileVisibility(fd(value))).toEqual({ ok: false });
  });

  it("alan yoksa reddedilir", () => {
    expect(parseProfileVisibility(fd())).toEqual({ ok: false });
  });
});

function form(entries: Record<string, string>): FormData {
  const form_data = new FormData();
  for (const [k, v] of Object.entries(entries)) form_data.set(k, v);
  return form_data;
}

describe("parseProfileSection (T-110)", () => {
  it.each(PROFILE_SECTIONS)("%s kabul edilir", (section) => {
    expect(parseProfileSection(form({ section, visible: "false" }))).toEqual({
      ok: true,
      section,
      visible: false,
    });
  });

  it.each(["is_public", "accepts_contact_requests", "headline", "", "SHOW_PHOTO"])(
    "listede olmayan '%s' reddedilir",
    (section) => {
      expect(parseProfileSection(form({ section, visible: "true" }))).toEqual({ ok: false });
    },
  );

  it("değer yalnız 'true'/'false' olabilir", () => {
    expect(parseProfileSection(form({ section: "show_photo", visible: "on" }))).toEqual({
      ok: false,
    });
  });
});

describe("parseProductHidden (T-110)", () => {
  const id = "00000000-0000-4000-8000-0000000000A1";

  it("UUID ve boolean kabul edilir; UUID küçük harfe çevrilir", () => {
    expect(parseProductHidden(form({ product_id: id, hidden: "true" }))).toEqual({
      ok: true,
      product_id: id.toLowerCase(),
      hidden: true,
    });
  });

  it.each([
    [{ product_id: "p-1", hidden: "true" }],
    [{ product_id: id, hidden: "1" }],
    [{ hidden: "false" }],
    [{ product_id: `${id}'; drop`, hidden: "true" }],
  ])("geçersiz gönderim reddedilir (%o)", (entries) => {
    expect(parseProductHidden(form(entries))).toEqual({ ok: false });
  });
});

describe("parseFeaturedProducts (T-111 · AC-7.1.1-03)", () => {
  const a = "00000000-0000-4000-8000-0000000000A1";
  const b = "00000000-0000-4000-8000-0000000000a2";

  it("boş alanları atlar, sırayı korur, küçük harfe çevirir", () => {
    expect(parseFeaturedProducts(form({ featured_1: "", featured_2: a, featured_3: b }))).toEqual({
      ok: true,
      product_ids: [a.toLowerCase(), b],
    });
  });

  it("hiç seçim yoksa boş liste (öne çıkanlar kaldırılır)", () => {
    expect(parseFeaturedProducts(form({}))).toEqual({ ok: true, product_ids: [] });
  });

  it("aynı ürün iki sırada seçilemez", () => {
    expect(parseFeaturedProducts(form({ featured_1: a, featured_2: a.toLowerCase() }))).toEqual({
      ok: false,
    });
  });

  it("UUID olmayan değer reddedilir", () => {
    expect(parseFeaturedProducts(form({ featured_1: "urun-1" }))).toEqual({ ok: false });
  });

  it("dördüncü alan okunmaz (en fazla 3)", () => {
    const parsed = parseFeaturedProducts(form({ featured_1: a, featured_4: b }));
    expect(parsed).toEqual({ ok: true, product_ids: [a.toLowerCase()] });
  });
});
