import { describe, expect, it } from "vitest";
import {
  effectiveRange,
  hasActiveSelectionFilters,
  isReversedRange,
  normalizeSelectionSearch,
  pageRange,
  parseSelectionListQuery,
  selectionListHref,
  selectionPageHref,
  splitPage,
  withoutAllSelectionFilters,
  withoutFrom,
  withoutSearch,
  withoutStatus,
  withoutTo,
  type SelectionListQuery,
} from "./list";

const EMPTY: SelectionListQuery = { statuses: [], from: null, to: null, q: "", page: 1 };

describe("seçki listesi adresi (T-067 · AC-4.1.4-02)", () => {
  it("durum filtresi çoklu seçilir; bilinmeyen kod ve tekrar atılır, sıra sabittir (TS-F4.1-023)", () => {
    const query = parseSelectionListQuery({
      status: ["archived", "draft", "yok", "draft", "published"],
    });
    expect(query.statuses).toEqual(["draft", "published", "archived"]);
  });

  it("durum seçilmemişse liste boş durum dizisiyle (Arşiv hariç) okunur", () => {
    expect(parseSelectionListQuery({}).statuses).toEqual([]);
    expect(parseSelectionListQuery({ status: "archived" }).statuses).toEqual(["archived"]);
  });

  it("tarih aralığı yalnızca geçerli YYYY-MM-DD günlerini kabul eder", () => {
    const query = parseSelectionListQuery({ from: "2026-12-01", to: "2026-02-30" });
    expect(query.from).toBe("2026-12-01");
    expect(query.to).toBeNull();
    expect(parseSelectionListQuery({ from: "12.01.2026" }).from).toBeNull();
  });

  it("ters tarih aralığı uygulanmaz ve uyarı için işaretlenir", () => {
    const query = parseSelectionListQuery({ from: "2026-12-20", to: "2026-12-01" });
    expect(isReversedRange(query)).toBe(true);
    expect(effectiveRange(query)).toEqual({ from: null, to: null });

    const sameDay = parseSelectionListQuery({ from: "2026-12-20", to: "2026-12-20" });
    expect(isReversedRange(sameDay)).toBe(false);
    expect(effectiveRange(sameDay)).toEqual({ from: "2026-12-20", to: "2026-12-20" });
  });

  it("başlık araması sadeleşir, harfler değiştirilmez (Türkçe eşleşme veritabanında)", () => {
    expect(parseSelectionListQuery({ q: "  İstanbul   Demo  " }).q).toBe("İstanbul Demo");
    for (const text of ["İstanbul", "istanbul", "ISTANBUL", "ıstanbul"]) {
      expect(normalizeSelectionSearch(text)).toBe(text);
    }
  });

  it("arama en fazla 100 karakterdir", () => {
    expect(Array.from(normalizeSelectionSearch("ş".repeat(150)))).toHaveLength(100);
  });

  it("geçersiz sayfa 1. sayfa sayılır", () => {
    for (const page of ["0", "-1", "1.5", "abc", "99999999999999999999"]) {
      expect(parseSelectionListQuery({ page }).page).toBe(1);
    }
    expect(parseSelectionListQuery({ page: "3" }).page).toBe(3);
  });
});

describe("aktif filtreler ve temizleme (T-067 · AC-4.1.4-03)", () => {
  const query: SelectionListQuery = {
    statuses: ["draft", "archived"],
    from: "2026-12-01",
    to: "2026-12-31",
    q: "Demo Günü",
    page: 3,
  };

  it("adres filtreleri taşır; boş değerler ve 1. sayfa yazılmaz", () => {
    expect(selectionListHref(EMPTY)).toBe("/review/selections");
    expect(selectionListHref(query)).toBe(
      "/review/selections?status=draft&status=archived&from=2026-12-01&to=2026-12-31&q=Demo+G%C3%BC" +
        "n%C3%BC&page=3",
    );
    expect(parseSelectionListQuery(Object.fromEntries(new URLSearchParams("q=x")))).toEqual({
      ...EMPTY,
      q: "x",
    });
  });

  it("aktif filtre ancak durum, tarih ya da arama seçiliyse vardır", () => {
    expect(hasActiveSelectionFilters(EMPTY)).toBe(false);
    expect(hasActiveSelectionFilters({ ...EMPTY, page: 4 })).toBe(false);
    expect(hasActiveSelectionFilters({ ...EMPTY, to: "2026-12-01" })).toBe(true);
    expect(hasActiveSelectionFilters({ ...EMPTY, q: "a" })).toBe(true);
  });

  it("tek filtre kaldırılınca diğerleri korunur ve 1. sayfaya dönülür", () => {
    expect(withoutStatus(query, "archived")).toBe(
      "/review/selections?status=draft&from=2026-12-01&to=2026-12-31&q=Demo+G%C3%BCn%C3%BC",
    );
    expect(withoutFrom(query)).not.toContain("from=");
    expect(withoutTo(query)).not.toContain("to=");
    expect(withoutSearch(query)).not.toContain("q=");
    expect(withoutSearch(query)).not.toContain("page=");
  });

  it("temizleme tüm filtreleri kaldırır", () => {
    expect(withoutAllSelectionFilters()).toBe("/review/selections");
  });
});

describe("sayfalama (T-067 · AC-4.1.4-01 · TS-F4.1-022)", () => {
  it("sayfa başına 20 seçki; sonraki sayfayı anlamak için 21 satır istenir", () => {
    expect(pageRange(1)).toEqual({ offset: 0, limit: 21 });
    expect(pageRange(3)).toEqual({ offset: 40, limit: 21 });
  });

  it("21. satır sonraki sayfa demektir, listede gösterilmez", () => {
    const rows = Array.from({ length: 21 }, (_, i) => i);
    expect(splitPage(rows)).toEqual({ items: rows.slice(0, 20), hasNextPage: true });
    expect(splitPage(rows.slice(0, 20))).toEqual({ items: rows.slice(0, 20), hasNextPage: false });
  });

  it("sayfa adresi aynı filtreleri korur", () => {
    expect(selectionPageHref({ ...EMPTY, statuses: ["closed"] }, 2)).toBe(
      "/review/selections?status=closed&page=2",
    );
    expect(selectionPageHref({ ...EMPTY, statuses: ["closed"], page: 2 }, 1)).toBe(
      "/review/selections?status=closed",
    );
  });
});
