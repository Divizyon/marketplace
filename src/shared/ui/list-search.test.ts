import { describe, expect, it } from "vitest";
import {
  SEARCH_MAX_LENGTH,
  asciiPattern,
  parseSearch,
  searchFilter,
  turkishPattern,
} from "./list-search";

const matches = (pattern: string, text: string) => new RegExp(pattern, "i").test(text);

describe("parseSearch", () => {
  it("ilk değeri alır, boşlukları teke indirir ve kırpar", () => {
    expect(parseSearch(["  ist   anbul ", "x"])).toBe("ist anbul");
  });
  it("boş ya da tanımsız değer boş metin olur", () => {
    expect(parseSearch(undefined)).toBe("");
    expect(parseSearch("   ")).toBe("");
  });
  it("uzunluğu harf sayısıyla sınırlar", () => {
    expect(Array.from(parseSearch("ş".repeat(200)))).toHaveLength(SEARCH_MAX_LENGTH);
  });
});

describe("turkishPattern", () => {
  it.each(["İstanbul", "istanbul", "ISTANBUL", "ıstanbul"])("İstanbul %s ile eşleşir", (text) => {
    expect(matches(turkishPattern("İstanbul"), text)).toBe(true);
    expect(matches(turkishPattern(text), "İstanbul")).toBe(true);
  });
  it("ş, ç, ğ, ö, ü büyük ve küçük biçimleri eşler", () => {
    expect(matches(turkishPattern("şçğöü"), "ŞÇĞÖÜ")).toBe(true);
    expect(matches(turkishPattern("ŞÇĞÖÜ"), "şçğöü")).toBe(true);
  });
  it("regex ve LIKE özel karakterleri sıradan metin sayılır", () => {
    expect(matches(turkishPattern("a.c"), "abc")).toBe(false);
    expect(matches(turkishPattern("a.c"), "a.c")).toBe(true);
    expect(matches(turkishPattern("100%"), "x100%y")).toBe(true);
    expect(matches(turkishPattern("%"), "abc")).toBe(false);
    expect(matches(turkishPattern("a_c"), "abc")).toBe(false);
    expect(matches(turkishPattern("(a|b)"), "a")).toBe(false);
  });
});

describe("asciiPattern", () => {
  it("slug için Türkçe harfleri ASCII'ye indirir", () => {
    expect(matches(asciiPattern("İstanbul Çarşı"), "istanbul carsi".replace(" ", " "))).toBe(true);
    expect(matches(asciiPattern("ıstanbul"), "istanbul-rehberi")).toBe(true);
  });
});

describe("searchFilter", () => {
  it("her sütun için imatch üretir ve değeri tırnaklar", () => {
    const filter = searchFilter("a,b", { text: ["name"], ascii: ["slug"] });
    expect(filter).toBe('name.imatch."a,b",slug.imatch."a,b"');
  });
  it("ters eğik çizgi ve çift tırnağı kaçırır", () => {
    expect(searchFilter('a"b', { text: ["name"] })).toBe('name.imatch."a\\"b"');
    expect(searchFilter("a\\b", { text: ["name"] })).toBe('name.imatch."a\\\\\\\\b"');
  });
});
