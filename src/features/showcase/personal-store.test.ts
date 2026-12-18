import { beforeEach, describe, expect, it } from "vitest";
import { forget, remember, type PersonalProduct } from "./personal-store";

const product = (n: number): PersonalProduct => ({
  slug: `urun-${n}`,
  name: `Ürün ${n}`,
  summary: "Sentetik özet",
  category: "Ulaşım",
});
const stored = (key: string) => JSON.parse(window.localStorage.getItem(key) ?? "[]");

describe("personal-store", () => {
  beforeEach(() => window.localStorage.clear());

  it("son bakılanı başa koyar, tekrarı kaldırır ve 12 ile sınırlar", () => {
    for (let n = 1; n <= 14; n++) remember("recent", product(n));
    remember("recent", product(5));
    const slugs = stored("dvz:recent").map((p: PersonalProduct) => p.slug);
    expect(slugs[0]).toBe("urun-5");
    expect(slugs).toHaveLength(12);
    expect(new Set(slugs).size).toBe(12);
  });

  it("kaydedileni listeden çıkarır; bozuk veriyi yok sayar", () => {
    remember("saved", product(1));
    forget("saved", "urun-1");
    expect(stored("dvz:saved")).toEqual([]);
    window.localStorage.setItem("dvz:saved", "{bozuk");
    remember("saved", product(2));
    expect(stored("dvz:saved").map((p: PersonalProduct) => p.slug)).toEqual(["urun-2"]);
  });
});
