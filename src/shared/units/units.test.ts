import { describe, expect, it } from "vitest";
import {
  acceptsVideoAsLink,
  categoryUnit,
  effectiveUnit,
  groupByUnit,
  readUnitCookie,
  requiresPlatform,
  resolveUnit,
  unitHref,
  unitLabel,
} from "./units";

describe("resolveUnit", () => {
  it("adresteki geçerli birim çerezden önce gelir", () => {
    expect(resolveUnit("animasyon", "yazilim")).toBe("animasyon");
    expect(resolveUnit(["yeni_medya", "yazilim"], null)).toBe("yeni_medya");
  });

  it("adreste birim yoksa çerez kullanılır", () => {
    expect(resolveUnit(undefined, "yazilim")).toBe("yazilim");
  });

  it("tumu çerezi yok sayar", () => {
    expect(resolveUnit("tumu", "yazilim")).toBeNull();
  });

  it("geçersiz değerler atılır", () => {
    expect(resolveUnit("blockchain", "yazilim")).toBe("yazilim");
    expect(resolveUnit(undefined, "bozuk")).toBeNull();
    expect(resolveUnit(null, undefined)).toBeNull();
  });
});

describe("readUnitCookie", () => {
  it("çerez metninden birimi okur", () => {
    expect(readUnitCookie("a=1; birim=yeni_medya; b=2")).toBe("yeni_medya");
    expect(readUnitCookie("birim=xx")).toBeNull();
    expect(readUnitCookie("")).toBeNull();
  });
});

describe("unitHref", () => {
  it("süzülen sayfada kalır, sayfa ve kategoriyi atar, diğer seçimleri korur", () => {
    const params = new URLSearchParams("chart=bakilan&category=web&page=2");
    expect(unitHref("/top", params, "animasyon")).toBe("/top?chart=bakilan&birim=animasyon");
    expect(unitHref("/", new URLSearchParams("q=oyun&birim=yazilim"), "yeni_medya")).toBe(
      "/?q=oyun&birim=yeni_medya",
    );
  });

  it("Tümü tumu üretir", () => {
    expect(unitHref("/categories", new URLSearchParams(), null)).toBe("/categories?birim=tumu");
  });

  it("başka sayfadan vitrine gider", () => {
    expect(unitHref("/collections", new URLSearchParams("x=1"), "yazilim")).toBe("/?birim=yazilim");
  });
});

describe("groupByUnit", () => {
  it("birim sırasıyla gruplar, boş grubu atar, birimsizleri sona koyar", () => {
    const groups = groupByUnit([
      { code: "video", unit: "yeni_medya" },
      { code: "web", unit: "yazilim" },
      { code: "eski", unit: null },
      { code: "mobile", unit: "yazilim" },
    ]);
    expect(groups.map((g) => [g.label, g.items.map((i) => i.code)])).toEqual([
      ["Yazılım", ["web", "mobile"]],
      ["Yeni Medya", ["video"]],
      [null, ["eski"]],
    ]);
  });
});

it("unitLabel", () => {
  expect(unitLabel("yeni_medya")).toBe("Yeni Medya");
  expect(unitLabel("x")).toBeNull();
});

describe("birime göre zorunlu alanlar (T-157)", () => {
  it.each([
    ["yazilim", "yazilim", true, false],
    ["yeni_medya", "yeni_medya", false, true],
    ["animasyon", "animasyon", false, true],
    [null, "yazilim", true, false],
    [undefined, "yazilim", true, false],
    ["bilinmeyen", "yazilim", true, false],
  ])("%s → %s (platform: %s, video: %s)", (unit, effective, platform, video) => {
    expect(effectiveUnit(unit)).toBe(effective);
    expect(requiresPlatform(unit)).toBe(platform);
    expect(acceptsVideoAsLink(unit)).toBe(video);
  });

  it("categoryUnit kategori kodundan birimi bulur; yoksa null", () => {
    const categories = [
      { value: "web", unit: "yazilim" },
      { value: "film", unit: "animasyon" },
      { value: "eski", unit: null },
    ];
    expect(categoryUnit(categories, "film")).toBe("animasyon");
    expect(categoryUnit(categories, "eski")).toBeNull();
    expect(categoryUnit(categories, "yok")).toBeNull();
    expect(categoryUnit(categories, null)).toBeNull();
  });
});
