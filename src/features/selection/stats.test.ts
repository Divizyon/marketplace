// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "./__fixtures__/db";
import { P1, P2, P3, SELECTION_ID, selection_row } from "./__fixtures__/selection";

const { db, requireProgramTeam } = vi.hoisted(() => ({
  db: { current: null as unknown },
  requireProgramTeam: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));

import { csv_disposition, get_access_stats, to_csv, type AccessStatsRow } from "./stats";

const fake = fake_db();

function row(product_id: string | null, name: string, total: number, before = 0): AccessStatsRow {
  return {
    product_id,
    name,
    qr: total,
    short_link: 0,
    selection_page: 0,
    total,
    before_event: before,
    event_day: total - before,
    after_event: 0,
  };
}

beforeEach(() => {
  fake.reset();
  db.current = fake.client;
  requireProgramTeam.mockReset().mockResolvedValue(undefined);
  fake.rows("get_selection", [selection_row()]);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("get_access_stats (US-4.3.3)", () => {
  it("yetkisizse okumaz", async () => {
    requireProgramTeam.mockRejectedValue(new Error("yetki"));
    await expect(get_access_stats(SELECTION_ID)).rejects.toThrow();
    expect(fake.calls).toHaveLength(0);
  });

  it("seçki sayfası ilk satırda, ürünler en çok açılandan aza", async () => {
    fake.rows("get_selection_access_stats", [
      row(null, "", 4),
      row(P1, "Ürün 1", 2),
      row(P2, "Ürün 2", 9),
      row(P3, "Kaldırılan", 0),
    ]);
    const result = await get_access_stats(SELECTION_ID);
    if (!result.ok || !result.data) throw new Error("veri bekleniyordu");
    expect(result.data.title).toBe("Demo Day · Aralık");
    expect(result.data.rows.map((r) => r.name)).toEqual([
      "Seçki sayfası",
      "Ürün 2",
      "Ürün 1",
      "Kaldırılan",
    ]);
    expect(fake.called("get_selection_access_stats")[0].args).toEqual({
      p_selection_id: SELECTION_ID,
    });
  });

  it("biçimsiz kimlikte ve olmayan seçkide null; okuma hatasında genel hata", async () => {
    expect(await get_access_stats("yok")).toEqual({ ok: true, data: null });
    fake.set("get_selection_access_stats", { data: null, error: { code: "XX000", message: "x" } });
    expect((await get_access_stats(SELECTION_ID)).ok).toBe(false);
    fake.rows("get_selection", []);
    expect(await get_access_stats(SELECTION_ID)).toEqual({ ok: true, data: null });
  });
});

describe("to_csv", () => {
  const csv = to_csv([row(null, "Seçki sayfası", 3), row(P1, 'Ürün "Bir", İş', 2)]);

  it("UTF-8 BOM, Türkçe başlıklar, virgül ayırıcı, CRLF; Etkinlik öncesi her zaman sütun", () => {
    expect(csv.startsWith("﻿")).toBe(true);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[0]).toBe(
      '"Ürün","QR","Kısa bağlantı","Seçki sayfası","Toplam","Etkinlik öncesi","Etkinlik günü","Etkinlik sonrası"',
    );
    expect(lines[1]).toBe('"Seçki sayfası",3,0,0,3,0,3,0');
    expect(lines.at(-1)).toBe("");
  });

  it("tırnak ve virgül kaçışlanır", () => {
    expect(csv).toContain('"Ürün ""Bir"", İş",2,0,0,2,0,2,0');
  });

  it.each(["=HYPERLINK(1)", "+1", "-2+3", "@SUM(A1)", "\tsekme", "\rcr"])(
    "%j formül olarak çalışmaz",
    (name) => {
      const line = to_csv([row(P1, name, 1)]).split("\r\n")[1];
      expect(line.startsWith(`"'`)).toBe(true);
    },
  );
});

describe("csv_disposition", () => {
  it("ASCII filename ve UTF-8 filename* taşır", () => {
    const header = csv_disposition("Demo Day · Aralık İstanbul");
    expect(header).toMatch(/^attachment; filename="[\x20-\x7e]+\.csv"; filename\*=UTF-8''/);
    expect(header).toContain('filename="demo-day-aralik-istanbul-erisim-istatistikleri.csv"');
    expect(decodeURIComponent(header.split("UTF-8''")[1])).toBe(
      "Demo Day · Aralık İstanbul erişim istatistikleri.csv",
    );
  });

  it("başlıktaki tırnak ve satır sonu başlığı bozamaz", () => {
    const header = csv_disposition('a"b\r\nSet-Cookie: x');
    expect(header).not.toMatch(/[\r\n]/);
    expect(header.split('"').length).toBe(3);
  });
});
