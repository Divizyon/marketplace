// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "./__fixtures__/db";
import { P1, SELECTION_ID } from "./__fixtures__/selection";

const { db } = vi.hoisted(() => ({ db: { current: null as unknown } }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "m.test", "x-forwarded-proto": "https" }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));

import {
  access_channel,
  follow_selection_product,
  follow_short_link,
  get_short_link_for_selection,
} from "./short-link";

const fake = fake_db();
const resolves = (row: Record<string, unknown> | null) =>
  fake.rows("resolve_selection_short_code", row ? [row] : []);
const recorded = () => fake.called("record_selection_access").map((c) => c.args);

beforeEach(() => {
  fake.reset();
  db.current = fake.client;
  fake.rows("record_selection_access", true);
  fake.rows("public_products", [{ id: P1, slug: "ornek-urun-1" }]);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("follow_short_link (AC-4.3.1-02)", () => {
  it("ürün kodu: id vitrinden slug ile bulunur, kanal sayılır, ürün sayfasına seçki işaretiyle gider", async () => {
    resolves({
      kind: "product",
      available: true,
      selection_id: SELECTION_ID,
      product_slug: "ornek-urun-1",
    });
    expect(await follow_short_link("HK2M3N4P", "qr")).toBe(
      `/showcase/ornek-urun-1?selection=${SELECTION_ID}`,
    );
    expect(fake.called("public_products")[0].filters).toEqual([["eq", "slug", "ornek-urun-1"]]);
    expect(recorded()).toEqual([
      { p_selection_id: SELECTION_ID, p_product_id: P1, p_channel: "qr" },
    ]);
  });

  it("seçki kodu: ürünsüz seçki ziyareti sayılır, seçki sayfasına gider", async () => {
    resolves({
      kind: "selection",
      available: true,
      selection_id: SELECTION_ID,
      product_slug: null,
    });
    expect(await follow_short_link("AB2CD3EF", null)).toBe(`/selections/${SELECTION_ID}`);
    expect(recorded()).toEqual([
      { p_selection_id: SELECTION_ID, p_product_id: null, p_channel: "short_link" },
    ]);
  });

  it("küçük harf ve boşluk önemsiz; çözümleyiciye büyük harf gider", async () => {
    resolves({
      kind: "selection",
      available: true,
      selection_id: SELECTION_ID,
      product_slug: null,
    });
    await follow_short_link(" ab2cd3ef ", null);
    expect(fake.called("resolve_selection_short_code")[0].args).toEqual({ p_code: "AB2CD3EF" });
  });

  it("kapalı seçkinin kodu erişime kapalı ekranına gider, sayılmaz", async () => {
    resolves({ kind: "selection", available: false, selection_id: null, product_slug: null });
    expect(await follow_short_link("PQ6RS7TU", "qr")).toBe("/selections/unavailable");
    expect(recorded()).toEqual([]);
  });

  it("Yayındaki seçkide vitrinden kalkmış ürünün kodu seçkiye dönüşlü 'Sayfa bulunamadı'ya gider, sayılmaz (AC-4.3.1-04)", async () => {
    resolves({
      kind: "product",
      available: false,
      selection_id: SELECTION_ID,
      product_slug: null,
    });
    expect(await follow_short_link("HK2M3N7S", "qr")).toBe(
      `/selections/unavailable?kind=product&selection=${SELECTION_ID}`,
    );
    expect(recorded()).toEqual([]);
    expect(fake.called("public_products")).toHaveLength(0);
  });

  it("kapalı seçkideki ürünün kodu seçkisiz 'Sayfa bulunamadı'ya gider, sayılmaz", async () => {
    resolves({ kind: "product", available: false, selection_id: null, product_slug: null });
    expect(await follow_short_link("HK2M3N7S", null)).toBe("/selections/unavailable?kind=product");
    expect(recorded()).toEqual([]);
  });

  it("bilinmeyen ya da biçimsiz kod seçki sayfasına (bulunamadı) gider; biçimsizde sorgu yok", async () => {
    resolves(null);
    expect(await follow_short_link("ZZZZZZZZ", null)).toBe("/selections/ZZZZZZZZ");
    fake.reset();
    expect(await follow_short_link("a/b", null)).toBe("/selections/a%2Fb");
    expect(fake.calls).toHaveLength(0);
  });

  it("sayım hatası yönlendirmeyi engellemez", async () => {
    resolves({
      kind: "selection",
      available: true,
      selection_id: SELECTION_ID,
      product_slug: null,
    });
    fake.set("record_selection_access", { data: null, error: { message: "boom" } });
    expect(await follow_short_link("AB2CD3EF", null)).toBe(`/selections/${SELECTION_ID}`);
  });

  it("çözümleyici hatası fırlatır (beklenmeyen hata)", async () => {
    fake.set("resolve_selection_short_code", { data: null, error: { message: "boom" } });
    await expect(follow_short_link("AB2CD3EF", null)).rejects.toThrow();
  });
});

describe("follow_selection_product (Ürün sayfasına git, AC-4.3.3-01)", () => {
  it("seçki sayfası kanalını sayar, vitrine yönlendirir", async () => {
    expect(await follow_selection_product(SELECTION_ID, P1)).toBe(
      `/showcase/ornek-urun-1?selection=${SELECTION_ID}`,
    );
    expect(fake.called("public_products")[0].filters).toEqual([["eq", "id", P1]]);
    expect(recorded()).toEqual([
      { p_selection_id: SELECTION_ID, p_product_id: P1, p_channel: "selection_page" },
    ]);
  });

  it("biçimsiz kimlik sayılmaz, sorgu yapılmaz", async () => {
    expect(await follow_selection_product(SELECTION_ID, "x")).toBe(`/selections/${SELECTION_ID}`);
    expect(await follow_selection_product("x", P1)).toBe("/selections/x");
    expect(fake.calls).toHaveLength(0);
  });

  it("ürün vitrinde değilse seçki sayfasına döner, sayılmaz", async () => {
    fake.rows("public_products", []);
    expect(await follow_selection_product(SELECTION_ID, P1)).toBe(`/selections/${SELECTION_ID}`);
    expect(recorded()).toEqual([]);
  });
});

it("kanal: yalnızca via=qr QR'dır, diğerleri kısa bağlantı", () => {
  expect(access_channel("qr")).toBe("qr");
  expect(access_channel(null)).toBe("short_link");
  expect(access_channel("list")).toBe("short_link");
});

describe("get_short_link_for_selection (AC-4.1.5-02/03)", () => {
  it("Yayında seçkinin kodunu public_selections'tan okur", async () => {
    fake.rows("public_selections", [{ short_code: "AB2CD3EF" }]);
    expect(await get_short_link_for_selection(SELECTION_ID)).toEqual({
      code: "AB2CD3EF",
      url: "https://m.test/s/AB2CD3EF",
    });
    const [call] = fake.called("public_selections");
    expect(call.select).toBe("short_code");
    expect(call.filters).toEqual([["eq", "id", SELECTION_ID]]);
  });

  it("Yayında değilse ya da yoksa null; biçimsiz kimlikte sorgu yok", async () => {
    fake.rows("public_selections", []);
    expect(await get_short_link_for_selection(SELECTION_ID)).toBeNull();
    fake.reset();
    expect(await get_short_link_for_selection("yok")).toBeNull();
    expect(fake.calls).toHaveLength(0);
  });

  it("okuma hatasında loglar, null", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    fake.set("public_selections", { data: null, error: { code: "42501", message: "izin" } });
    expect(await get_short_link_for_selection(SELECTION_ID)).toBeNull();
    expect(log).toHaveBeenCalledWith("[selection] public_selections:", "42501", "izin");
  });
});
