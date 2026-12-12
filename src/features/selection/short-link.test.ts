// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { maybeSingle, from, eq } = vi.hoisted(() => {
  const maybeSingle = vi.fn();
  const eq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  return { maybeSingle, eq, from: vi.fn(() => ({ select })) };
});

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ host: "marketplace.divizyon.dev", "x-forwarded-proto": "https" }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ schema: () => ({ from }) }),
}));

import { SHORT_CODE_PATTERN } from "./paths";
import {
  access_channel,
  follow_short_link,
  get_short_link_for_product,
  get_short_link_for_selection,
  istanbul_day,
  resolve_short_code,
} from "./short-link";
import { synthetic } from "./synthetic";

const SELECTION = "5e1ec710-0000-4000-8000-000000000001";
const P1 = "9a0d0c70-0000-4000-8000-000000000001";
// 23:30 UTC = ertesi gün 02:30 İstanbul.
const AT = new Date("2026-12-13T23:30:00.000Z");

const count = (code: string, channel: string) =>
  synthetic.access_counts().get([code, channel, "2026-12-14"].join("|")) ?? 0;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("kısa kodlar", () => {
  it("biçim 8 karakter; karışabilen 0/O, 1/I/L kullanılmaz (AC-4.1.5-02)", () => {
    expect(SHORT_CODE_PATTERN.test("AB2CD3EF")).toBe(true);
    for (const code of ["AB2CD3E0", "AB2CD3EO", "AB2CD3E1", "AB2CD3EI", "AB2CD3EL", "AB2CD3E"]) {
      expect(SHORT_CODE_PATTERN.test(code)).toBe(false);
    }
  });

  it("8 karakter, karışabilen karakter yok, benzersiz (AC-4.3.1-01)", () => {
    const codes = synthetic.all_codes();
    expect(codes.every((c) => SHORT_CODE_PATTERN.test(c))).toBe(true);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("bağlantı yolu 25 karakteri aşmaz", async () => {
    const link = await get_short_link_for_product(SELECTION, P1);
    expect(link).toEqual({ code: "HK2M3N4P", url: "https://marketplace.divizyon.dev/s/HK2M3N4P" });
    expect(new URL(link!.url).pathname.length).toBeLessThanOrEqual(25);
  });
});

describe("get_short_link_for_selection (T-068)", () => {
  it("Yayında seçkinin kodu public_selections'tan okunur; site adresiyle bağlantı kurulur (AC-4.1.5-02)", async () => {
    maybeSingle.mockResolvedValue({ data: { short_code: "AB2CD3EF" }, error: null });

    const link = await get_short_link_for_selection(SELECTION);
    expect(link).toEqual({ code: "AB2CD3EF", url: "https://marketplace.divizyon.dev/s/AB2CD3EF" });
    expect(new URL(link!.url).pathname.length).toBeLessThanOrEqual(25);
    expect(from).toHaveBeenCalledWith("public_selections");
    expect(eq).toHaveBeenCalledWith("id", SELECTION);
  });

  it("Yayında olmayan (satır yok) ya da okunamayan seçkide bağlantı yok (AC-4.1.5-03)", async () => {
    maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    expect(await get_short_link_for_selection(SELECTION)).toBeNull();

    maybeSingle.mockResolvedValueOnce({ data: null, error: { code: "XX000", message: "x" } });
    expect(await get_short_link_for_selection(SELECTION)).toBeNull();
  });

  it("kimlik biçiminde olmayan değer sorguya gitmez", async () => {
    expect(await get_short_link_for_selection("x")).toBeNull();
    expect(from).not.toHaveBeenCalled();
  });
});

describe("follow_short_link", () => {
  it("ürün kodu vitrindeki ürün sayfasına seçki işaretiyle gider ve kanalı sayar", async () => {
    const before = count("HK2M3N4P", "qr");
    expect(await follow_short_link("HK2M3N4P", "qr", AT)).toBe(
      `/showcase/ornek-urun-1?selection=${SELECTION}`,
    );
    expect(count("HK2M3N4P", "qr")).toBe(before + 1);
  });

  it("seçki kodu seçki sayfasına (id ile) gider ve seçki ziyaretini sayar", async () => {
    const before = count("AB2CD3EF", "short_link");
    expect(await follow_short_link("AB2CD3EF", null, AT)).toBe(`/selections/${SELECTION}`);
    expect(count("AB2CD3EF", "short_link")).toBe(before + 1);
  });

  it("küçük harfle yazılan kodu kabul eder", async () => {
    expect(await follow_short_link("hk2m3n4p", null, AT)).toBe(
      `/showcase/ornek-urun-1?selection=${SELECTION}`,
    );
  });

  it("vitrinden kalkmış ürünün kodu yine ürün sayfasına gider (404 + dönüş bağlantısı)", async () => {
    expect(await follow_short_link("HK2M3N7S", null, AT)).toBe(
      `/showcase/ornek-urun-4?selection=${SELECTION}`,
    );
  });

  it("Yayında olmayan seçkinin kodları seçki sayfasına gider, sayılmaz", async () => {
    const before = synthetic.access_counts().size;
    expect(await follow_short_link("JR2T3V4W", "qr", AT)).toBe(
      "/selections/5e1ec710-0000-4000-8000-000000000002",
    );
    expect(await follow_short_link("PQ6RS7TU", "qr", AT)).toBe(
      "/selections/5e1ec710-0000-4000-8000-000000000003",
    );
    expect(synthetic.access_counts().size).toBe(before);
  });

  it("bilinmeyen ya da biçimsiz kod seçki sayfasına (bulunamadı) gider", async () => {
    expect(await follow_short_link("ZZZZZZZZ", null, AT)).toBe("/selections/ZZZZZZZZ");
    expect(await follow_short_link("a/b", null, AT)).toBe("/selections/a%2Fb");
  });
});

describe("resolve_short_code", () => {
  it("seçki ve ürün kodunu sözleşme biçiminde çözer", async () => {
    expect(await resolve_short_code("AB2CD3EF")).toEqual({
      kind: "selection",
      available: true,
      selection_id: SELECTION,
      product_slug: null,
    });
    expect(await resolve_short_code("JR2T3V4W")).toEqual({
      kind: "product",
      available: false,
      selection_id: "5e1ec710-0000-4000-8000-000000000002",
      product_slug: "ornek-urun-7",
    });
    expect(await resolve_short_code("ZZZZZZZZ")).toBeNull();
  });
});

describe("yardımcılar", () => {
  it("kanal: qr, list → selection_page, diğerleri short_link", () => {
    expect(access_channel("qr")).toBe("qr");
    expect(access_channel("list")).toBe("selection_page");
    expect(access_channel(null)).toBe("short_link");
    expect(access_channel("xyz")).toBe("short_link");
  });

  it("gün Europe/Istanbul'a göre hesaplanır", () => {
    expect(istanbul_day(AT)).toBe("2026-12-14");
  });
});
