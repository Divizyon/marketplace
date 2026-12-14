import { describe, expect, it } from "vitest";
import type { AccessStatsRow } from "./stats";
import { DEFAULT_STATS_SORT, next_sort, sort_access_rows } from "./stats-sort";

function row(
  product_id: string | null,
  total: number,
  qr: number,
  short_link: number,
): AccessStatsRow {
  return {
    product_id,
    name: product_id ?? "Seçki sayfası",
    qr,
    short_link,
    selection_page: total - qr - short_link,
    total,
    before_event: 0,
    event_day: total,
    after_event: 0,
  };
}

// Sunucunun sırası: seçki sayfası, sonra toplama göre azalan; p2 ile p3 toplamda eşit.
const ROWS = [row(null, 50, 0, 0), row("p1", 9, 1, 8), row("p2", 5, 5, 0), row("p3", 5, 2, 3)];
const ids = (rows: AccessStatsRow[]) => rows.map((r) => r.product_id);

describe("sort_access_rows (AC-4.3.3-01)", () => {
  it("varsayılan: toplam açılmaya göre azalan", () => {
    expect(ids(sort_access_rows(ROWS, DEFAULT_STATS_SORT))).toEqual([null, "p1", "p2", "p3"]);
  });

  it("toplam artan; eşitlikte sunucunun sırası korunur", () => {
    expect(ids(sort_access_rows(ROWS, { key: "total", dir: "asc" }))).toEqual([
      null,
      "p2",
      "p3",
      "p1",
    ]);
  });

  it("QR ve kısa bağlantıya göre iki yönde sıralar", () => {
    expect(ids(sort_access_rows(ROWS, { key: "qr", dir: "desc" }))).toEqual([
      null,
      "p2",
      "p3",
      "p1",
    ]);
    expect(ids(sort_access_rows(ROWS, { key: "qr", dir: "asc" }))).toEqual([
      null,
      "p1",
      "p3",
      "p2",
    ]);
    expect(ids(sort_access_rows(ROWS, { key: "short_link", dir: "desc" }))).toEqual([
      null,
      "p1",
      "p3",
      "p2",
    ]);
    expect(ids(sort_access_rows(ROWS, { key: "short_link", dir: "asc" }))).toEqual([
      null,
      "p2",
      "p3",
      "p1",
    ]);
  });

  it("seçki sayfası satırı her sıralamada ilk satırdır; girdi dizisi değişmez", () => {
    const input = [...ROWS].reverse();
    expect(sort_access_rows(input, { key: "qr", dir: "asc" })[0].product_id).toBeNull();
    expect(ids(input)).toEqual(["p3", "p2", "p1", null]);
  });
});

describe("next_sort", () => {
  it("aynı sütunda yönü çevirir", () => {
    expect(next_sort({ key: "total", dir: "desc" }, "total")).toEqual({ key: "total", dir: "asc" });
    expect(next_sort({ key: "total", dir: "asc" }, "total")).toEqual({ key: "total", dir: "desc" });
  });

  it("yeni sütun azalan başlar", () => {
    expect(next_sort({ key: "total", dir: "asc" }, "qr")).toEqual({ key: "qr", dir: "desc" });
  });
});
