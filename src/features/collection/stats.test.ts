import { describe, expect, it } from "vitest";
import {
  csv_disposition,
  has_stats,
  parse_stats_range,
  to_csv,
  type CollectionStats,
} from "./stats";

const EMPTY: CollectionStats = { page: 0, qr: 0, embed: 0, products: [] };

describe("parse_stats_range", () => {
  it.each([
    ["7", 7],
    ["30", 30],
    ["all", null],
    [undefined, 7],
    ["365", 7],
    [["30", "7"], 7],
  ])("%j → %j gün", (value, days) => {
    expect(parse_stats_range(value).days).toBe(days);
  });
});

describe("has_stats", () => {
  it("yalnız ürün açılışı ya da yalnız ziyaret de veridir", () => {
    expect(has_stats(EMPTY)).toBe(false);
    expect(has_stats({ ...EMPTY, embed: 1 })).toBe(true);
    expect(has_stats({ ...EMPTY, products: [{ product_id: "1", name: "A", opens: 1 }] })).toBe(
      true,
    );
  });
});

describe("to_csv", () => {
  it("BOM, CRLF, ziyaretler ve ürünler; tırnak ve formül kaçışı", () => {
    const csv = to_csv(
      {
        page: 1200,
        qr: 3,
        embed: 0,
        products: [
          { product_id: "1", name: 'Şehir "Rehberi"', opens: 9 },
          { product_id: "2", name: "=1+1", opens: 2 },
        ],
      },
      parse_stats_range("30"),
    );
    expect(csv).toBe(
      [
        '﻿"Zaman aralığı","Ölçüm","Ürün","Sayı"',
        '"30 gün","Sayfa ziyareti","",1200',
        '"30 gün","QR\'dan gelen ziyaret","",3',
        '"30 gün","Gömmeden gelen ziyaret","",0',
        '"30 gün","Ürün açılışı","Şehir ""Rehberi""",9',
        '"30 gün","Ürün açılışı","\'=1+1",2',
        "",
      ].join("\r\n"),
    );
  });
});

describe("csv_disposition", () => {
  it("ASCII yedek slug'dan, UTF-8 ad başlıktan gelir; başlıktaki tırnak başlığı bozmaz", () => {
    const value = csv_disposition("yaz-sprinti", `Yaz "Sprint'i"\r\n`, parse_stats_range("all"));
    expect(value).toMatch(
      /^attachment; filename="yaz-sprinti-istatistik-all\.csv"; filename\*=UTF-8''/,
    );
    const encoded = value.split("UTF-8''")[1] ?? "";
    expect(encoded).toMatch(/^[A-Za-z0-9%._~!-]+$/);
    expect(decodeURIComponent(encoded)).toBe(`Yaz "Sprint'i" istatistikleri (Tümü).csv`);
  });
});
