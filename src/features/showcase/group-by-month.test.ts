import { describe, expect, it } from "vitest";
import { groupByPublishedMonth, withPublishedDate } from "./group-by-month";

// Sentetik veri (repo public, gerçek ürün verisi kullanılmaz).
type Item = { id: string; publishedAt: string | null };
const item = (id: string, publishedAt: string | null): Item => ({ id, publishedAt });
const ids = (items: readonly Item[]) => items.map((i) => i.id);

describe("groupByPublishedMonth", () => {
  it("ay sınırında ürünleri ayrı aylara koyar, en yeni ay önce", () => {
    const groups = groupByPublishedMonth([
      item("kasim-sonu", "2026-11-29T10:00:00Z"),
      item("aralik-basi", "2026-12-01T10:00:00Z"),
      item("aralik-ortasi", "2026-12-15T10:00:00Z"),
    ]);
    expect(groups.map((g) => g.key)).toEqual(["2026-12", "2026-11"]);
    expect(groups[0]).toMatchObject({ year: 2026, month: 12, title: "Aralık ayında çıkanlar" });
    expect(ids(groups[0].items)).toEqual(["aralik-ortasi", "aralik-basi"]);
    expect(groups[1]).toMatchObject({ title: "Kasım ayında çıkanlar" });
  });

  it("yıl geçişinde Ocak 2027 Aralık 2026'nın üstünde durur", () => {
    const groups = groupByPublishedMonth([
      item("aralik", "2026-12-20T10:00:00Z"),
      item("ocak", "2027-01-05T10:00:00Z"),
    ]);
    expect(groups.map((g) => [g.title, g.year])).toEqual([
      ["Ocak ayında çıkanlar", 2027],
      ["Aralık ayında çıkanlar", 2026],
    ]);
  });

  it("ay İstanbul saatine göre belirlenir (gece yarısı sınırı, UTC+3)", () => {
    const groups = groupByPublishedMonth([
      // 30 Kasım 23:59 İstanbul
      item("kasim", "2026-11-30T20:59:00Z"),
      // 1 Aralık 00:30 İstanbul (UTC'de hâlâ 30 Kasım)
      item("aralik", "2026-11-30T21:30:00Z"),
      // 1 Ocak 2027 00:10 İstanbul (UTC'de hâlâ 2026)
      item("yilbasi", "2026-12-31T21:10:00Z"),
    ]);
    expect(groups.map((g) => [g.key, ids(g.items)])).toEqual([
      ["2027-01", ["yilbasi"]],
      ["2026-12", ["aralik"]],
      ["2026-11", ["kasim"]],
    ]);
  });

  it("ay içinde en yeni ürün önce gelir, gelen sıradan bağımsız", () => {
    const [group] = groupByPublishedMonth([
      item("eski", "2026-12-02T10:00:00Z"),
      item("yeni", "2026-12-18T10:00:00Z"),
      item("orta", "2026-12-10T10:00:00Z"),
    ]);
    expect(ids(group.items)).toEqual(["yeni", "orta", "eski"]);
  });

  it("tarihsiz ürünü atlar, ürünü olmayan ay oluşmaz", () => {
    const groups = groupByPublishedMonth([
      item("tarihsiz", null),
      item("bozuk", "tarih-degil"),
      item("ekim", "2026-10-10T10:00:00Z"),
      item("aralik", "2026-12-10T10:00:00Z"),
    ]);
    expect(groups.map((g) => g.key)).toEqual(["2026-12", "2026-10"]);
    expect(groups.flatMap((g) => ids(g.items))).toEqual(["aralik", "ekim"]);
  });

  it("boş listede grup yok", () => {
    expect(groupByPublishedMonth([])).toEqual([]);
  });
});

describe("withPublishedDate", () => {
  it("boş ya da bozuk tarihli ürünü eler, gelen sırayı korur", () => {
    const result = withPublishedDate([
      item("eski", "2026-10-10T10:00:00Z"),
      item("tarihsiz", null),
      item("yeni", "2026-12-10T10:00:00Z"),
      item("bozuk", "tarih-degil"),
      item("bos", ""),
    ]);
    expect(ids(result)).toEqual(["eski", "yeni"]);
  });
});
