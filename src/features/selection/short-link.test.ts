// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc, maybeSingle, from, eq } = vi.hoisted(() => {
  const maybeSingle = vi.fn();
  const eq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  return { rpc: vi.fn(), maybeSingle, eq, from: vi.fn(() => ({ select })) };
});

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ host: "marketplace.divizyon.dev", "x-forwarded-proto": "https" }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ schema: () => ({ rpc, from }) }),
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

type Row = {
  kind: string;
  available: boolean;
  selection_id: string | null;
  product_slug: string | null;
};

/** `resolve_selection_short_code` taklidi: koda göre satır (sentetik). */
function resolves(rows: Record<string, Row>) {
  rpc.mockImplementation(async (_name: string, args: { p_code: string }) => ({
    data: rows[args.p_code] ? [rows[args.p_code]] : [],
    error: null,
  }));
}

const ROWS: Record<string, Row> = {
  AB2CD3EF: { kind: "selection", available: true, selection_id: SELECTION, product_slug: null },
  HK2M3N4P: {
    kind: "product",
    available: true,
    selection_id: SELECTION,
    product_slug: "ornek-urun-1",
  },
  // Kapalı seçkinin kodu ve vitrinden kalkmış ürünün kodu: kimliksiz döner (secki-sunum.md).
  JR2T3V4W: { kind: "selection", available: false, selection_id: null, product_slug: null },
  HK2M3N7S: { kind: "product", available: false, selection_id: null, product_slug: null },
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  resolves(ROWS);
});

describe("kısa kodlar", () => {
  it("biçim 8 karakter; karışabilen 0/O, 1/I/L kullanılmaz (AC-4.1.5-02 · AC-4.3.1-01)", () => {
    expect(SHORT_CODE_PATTERN.test("AB2CD3EF")).toBe(true);
    for (const code of ["AB2CD3E0", "AB2CD3EO", "AB2CD3E1", "AB2CD3EI", "AB2CD3EL", "AB2CD3E"]) {
      expect(SHORT_CODE_PATTERN.test(code)).toBe(false);
    }
    const codes = synthetic.all_codes();
    expect(codes.every((c) => SHORT_CODE_PATTERN.test(c))).toBe(true);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("ürün bağlantısı (sentetik, sahne için) yolu 25 karakteri aşmaz", async () => {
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

describe("resolve_short_code (T-068)", () => {
  it("resolve_selection_short_code'u çağırır; seçki ve ürün kodunu sözleşme biçiminde döner (AC-4.1.5-03)", async () => {
    expect(await resolve_short_code("AB2CD3EF")).toEqual({
      kind: "selection",
      available: true,
      selection_id: SELECTION,
      product_slug: null,
    });
    expect(rpc).toHaveBeenCalledWith("resolve_selection_short_code", { p_code: "AB2CD3EF" });
    expect(await resolve_short_code("HK2M3N4P")).toEqual({
      kind: "product",
      available: true,
      selection_id: SELECTION,
      product_slug: "ornek-urun-1",
    });
  });

  it("Taslak ya da bilinmeyen kod (satır yok), kimliksiz satır ve okuma hatası null döner", async () => {
    expect(await resolve_short_code("ZZZZZZZZ")).toBeNull();
    expect(await resolve_short_code("JR2T3V4W")).toBeNull();
    rpc.mockResolvedValueOnce({ data: null, error: { code: "XX000", message: "x" } });
    expect(await resolve_short_code("AB2CD3EF")).toBeNull();
  });

  it("kimliği olan ama kapalı seçkinin kodu available: false döner", async () => {
    resolves({
      AB2CD3EF: {
        kind: "selection",
        available: false,
        selection_id: SELECTION,
        product_slug: null,
      },
    });
    expect(await resolve_short_code("AB2CD3EF")).toMatchObject({ available: false });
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

  it("Yayında seçkinin kodu izleyici sayfasına (id ile) gider ve seçki ziyaretini sayar (AC-4.1.5-03)", async () => {
    const before = count("AB2CD3EF", "short_link");
    expect(await follow_short_link("AB2CD3EF", null, AT)).toBe(`/selections/${SELECTION}`);
    expect(count("AB2CD3EF", "short_link")).toBe(before + 1);
  });

  it("küçük harfle yazılan kodu büyük harfe çevirip çözer", async () => {
    expect(await follow_short_link("hk2m3n4p", null, AT)).toBe(
      `/showcase/ornek-urun-1?selection=${SELECTION}`,
    );
    expect(rpc).toHaveBeenCalledWith("resolve_selection_short_code", { p_code: "HK2M3N4P" });
  });

  it("kapalı seçkinin ve vitrinden kalkmış ürünün kodu açılmaz, sayılmaz (AC-4.1.5-03, -04)", async () => {
    const before = synthetic.access_counts().size;
    expect(await follow_short_link("JR2T3V4W", "qr", AT)).toBe("/selections/JR2T3V4W");
    expect(await follow_short_link("HK2M3N7S", "qr", AT)).toBe("/selections/HK2M3N7S");
    expect(synthetic.access_counts().size).toBe(before);
  });

  it("kimliği dönen kapalı seçkinin kodu seçki sayfasına (erişime kapalı) gider, sayılmaz", async () => {
    resolves({
      AB2CD3EF: {
        kind: "selection",
        available: false,
        selection_id: SELECTION,
        product_slug: null,
      },
    });
    const before = synthetic.access_counts().size;
    expect(await follow_short_link("AB2CD3EF", "qr", AT)).toBe(`/selections/${SELECTION}`);
    expect(synthetic.access_counts().size).toBe(before);
  });

  it("bilinmeyen ya da biçimsiz kod seçki sayfasına (bulunamadı) gider; biçimsiz kod sorguya gitmez", async () => {
    expect(await follow_short_link("ZZZZZZZZ", null, AT)).toBe("/selections/ZZZZZZZZ");
    rpc.mockClear();
    expect(await follow_short_link("a/b", null, AT)).toBe("/selections/a%2Fb");
    expect(rpc).not.toHaveBeenCalled();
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
