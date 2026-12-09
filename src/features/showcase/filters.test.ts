import { describe, expect, it } from "vitest";
import {
  hasActiveFilters,
  parseShowcaseQuery,
  showcaseHref,
  withoutAllFilters,
  withoutFilter,
} from "./filters";
import type { FilterOptions, ShowcaseQuery } from "./types";

const options: FilterOptions = {
  category: [
    { value: "web", label: "Web" },
    { value: "mobile", label: "Mobil" },
  ],
  maturity: [
    { value: "demo", label: "Demo" },
    { value: "beta", label: "Beta" },
  ],
  platform: [{ value: "ios", label: "iOS" }],
  source: [{ value: "hackathon", label: "Hackathon" }],
};

const empty: ShowcaseQuery = {
  category: [],
  maturity: [],
  platform: [],
  source: [],
  sort: "newest",
};

describe("parseShowcaseQuery", () => {
  it("parametre yoksa filtresiz, en yeni sıralamayla döner", () => {
    expect(parseShowcaseQuery({}, options)).toEqual(empty);
  });

  it("tekli ve çoklu değerleri okur, sözlük sırasına dizer", () => {
    expect(
      parseShowcaseQuery({ category: ["mobile", "web"], maturity: "beta", sort: "name" }, options),
    ).toEqual({ ...empty, category: ["web", "mobile"], maturity: ["beta"], sort: "name" });
  });

  it("bilinmeyen kodu, tekrarı ve başka filtrenin kodunu atar", () => {
    expect(
      parseShowcaseQuery(
        { category: ["web", "web", "yok", "beta"], platform: "<script>", source: "" },
        options,
      ),
    ).toEqual({ ...empty, category: ["web"] });
  });

  it("geçersiz sıralama varsayılana düşer, ilk sıralama değeri geçerlidir", () => {
    expect(parseShowcaseQuery({ sort: "hasOwnProperty" }, options).sort).toBe("newest");
    expect(parseShowcaseQuery({ sort: ["updated", "name"] }, options).sort).toBe("updated");
  });
});

describe("showcaseHref", () => {
  it("filtresiz ve varsayılan sıralamada kök adresi verir", () => {
    expect(showcaseHref(empty)).toBe("/");
  });

  it("çoklu değeri tekrarlanan parametreyle yazar, varsayılan olmayan sıralamayı ekler", () => {
    expect(
      showcaseHref({
        ...empty,
        category: ["web", "mobile"],
        source: ["hackathon"],
        sort: "updated",
      }),
    ).toBe("/?category=web&category=mobile&source=hackathon&sort=updated");
  });

  it("adresten okunan durum aynı adresi üretir (yenileme ve paylaşım, AC-3.4.1-03)", () => {
    const href = "/?category=web&maturity=demo&maturity=beta&platform=ios&sort=name";
    const params = new URLSearchParams(href.slice(2));
    const raw = Object.fromEntries([...params.keys()].map((k) => [k, params.getAll(k)]));
    expect(showcaseHref(parseShowcaseQuery(raw, options))).toBe(href);
  });
});

describe("aktif filtre adresleri (AC-3.4.1-02)", () => {
  const query: ShowcaseQuery = {
    ...empty,
    category: ["web", "mobile"],
    maturity: ["beta"],
    sort: "name",
  };

  it("tek değeri kaldırır, diğerlerini ve sıralamayı korur", () => {
    expect(withoutFilter(query, "category", "web")).toBe(
      "/?category=mobile&maturity=beta&sort=name",
    );
  });

  it("Filtreleri Temizle tüm filtreleri kaldırır, sıralamayı korur", () => {
    expect(withoutAllFilters(query)).toBe("/?sort=name");
  });

  it("aktif filtre varlığını sıralamadan bağımsız söyler", () => {
    expect(hasActiveFilters(query)).toBe(true);
    expect(hasActiveFilters({ ...empty, sort: "updated" })).toBe(false);
  });
});
