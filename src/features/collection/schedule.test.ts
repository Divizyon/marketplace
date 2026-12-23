// @vitest-environment node
import { describe, expect, it } from "vitest";
import { has_list_filter, list_href, parse_list_filter } from "./list";
import { collection_phase, schedule_text, validate_schedule } from "./schedule";

const TODAY = "2026-12-15";
const published = (starts_on: string | null, ends_on: string | null) => ({
  status: "published" as const,
  starts_on,
  ends_on,
  is_featured: false,
});

describe("yayın tarihleri (AC-8.1.4-01)", () => {
  it.each([
    [null, null, "live"],
    [TODAY, TODAY, "live"],
    ["2026-12-16", null, "scheduled"],
    [null, "2026-12-14", "expired"],
  ])("başlangıç %s, bitiş %s → %s", (starts_on, ends_on, phase) => {
    expect(collection_phase(published(starts_on, ends_on), TODAY)).toBe(phase);
  });

  it("taslak ve kapalıda tarih durumu değiştirmez", () => {
    const closed = { ...published(null, "2026-12-01"), status: "closed" as const };
    expect(collection_phase(closed, TODAY)).toBe("closed");
    expect(schedule_text(closed, TODAY)).toBeNull();
  });

  it("açılış ve bitiş gününü yazar", () => {
    expect(schedule_text(published("2026-12-20", "2026-12-31"), TODAY)).toBe(
      "Açılış: 20 Ara 2026 · Bitiş: 31 Ara 2026",
    );
    expect(schedule_text(published("2026-12-01", null), TODAY)).toBeNull();
    expect(schedule_text(published(null, "2026-12-14"), TODAY)).toBe("Süresi doldu");
  });

  it("boş tarih null olur; bugün ve geçmiş başlangıç geçerlidir", () => {
    expect(validate_schedule({ starts_on: " ", ends_on: "" }, TODAY)).toEqual({
      ok: true,
      data: { starts_on: null, ends_on: null },
    });
    expect(validate_schedule({ starts_on: "2026-01-01", ends_on: TODAY }, TODAY).ok).toBe(true);
  });

  it.each([
    [{ starts_on: "2026-02-30", ends_on: "" }, "starts_on"],
    [{ starts_on: "", ends_on: "yarın" }, "ends_on"],
    [{ starts_on: "", ends_on: "2026-12-14" }, "ends_on"],
    [{ starts_on: "2026-12-20", ends_on: "2026-12-19" }, "ends_on"],
  ])("%o reddedilir", (schedule, field) => {
    const result = validate_schedule(schedule, TODAY);
    expect(result.ok ? [] : Object.keys(result.field_errors)).toEqual([field]);
  });
});

describe("liste filtresi (AC-8.1.4-04)", () => {
  it("adresten okur, bilinmeyen kodu ve tekrarı atar, aynı adresi üretir", () => {
    const filter = parse_list_filter({ status: ["closed", "draft", "x", "draft"], kind: "theme" });
    expect(filter).toEqual({ statuses: ["draft", "closed"], kinds: ["theme"] });
    expect(list_href(filter)).toBe("/review/collections?status=draft&status=closed&kind=theme");
  });

  it("filtre yoksa liste adresi sadedir", () => {
    const filter = parse_list_filter({});
    expect(has_list_filter(filter)).toBe(false);
    expect(list_href(filter)).toBe("/review/collections");
  });
});

describe("liste araması (CU-z8r3fee69f)", () => {
  it("q adresten doğrulanarak okunur, süzgeç sayılır ve adrese yazılır", () => {
    const filter = parse_list_filter({ q: "  ıstanbul   x ", kind: "theme" });
    expect(filter).toEqual({ statuses: [], kinds: ["theme"], q: "ıstanbul x" });
    expect(has_list_filter(filter)).toBe(true);
    expect(list_href(filter)).toBe("/review/collections?kind=theme&q=%C4%B1stanbul+x");
  });
  it("boş q süzgeç sayılmaz", () => {
    expect(parse_list_filter({ q: "   " })).toEqual({ statuses: [], kinds: [] });
  });
});
