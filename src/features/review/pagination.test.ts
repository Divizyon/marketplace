import { describe, expect, it } from "vitest";
import { PAGE_SIZE, pageHref, paginate, parsePage } from "./pagination";

describe("parsePage", () => {
  it("geçerli sayıyı okur, ilk değeri alır", () => {
    expect(parsePage("3")).toBe(3);
    expect(parsePage(["2", "9"])).toBe(2);
  });
  it.each([undefined, "", "0", "-1", "1.5", "abc", "1e3", "99999999999999999999"])(
    "%s geçersizdir, 1. sayfa sayılır",
    (value) => {
      expect(parsePage(value)).toBe(1);
    },
  );
});

describe("paginate", () => {
  const rows = Array.from({ length: 12 }, (_, index) => index + 1);
  it("sayfa başına 5 satır döner", () => {
    expect(PAGE_SIZE).toBe(5);
    expect(paginate(rows, 1)).toEqual({ items: [1, 2, 3, 4, 5], page: 1, total: 12 });
    expect(paginate(rows, 3)).toEqual({ items: [11, 12], page: 3, total: 12 });
  });
  it("sayfa son sayfaya çekilir, boş listede 1. sayfa kalır", () => {
    expect(paginate(rows, 99).page).toBe(3);
    expect(paginate([], 4)).toEqual({ items: [], page: 1, total: 0 });
  });
});

describe("pageHref", () => {
  it("parametreleri korur, 1. sayfada sayfa parametresi yazmaz, bağlantı çapası ekler", () => {
    expect(pageHref("/review/teams", { q: "ıstanbul", x: undefined }, "page", 2)).toBe(
      "/review/teams?q=%C4%B1stanbul&page=2",
    );
    expect(pageHref("/review/teams", {}, "page", 1)).toBe("/review/teams");
    expect(pageHref("/a", { q: "x" }, "dp", 3, "drafts")).toBe("/a?q=x&dp=3#drafts");
  });
});
