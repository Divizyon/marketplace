import { describe, expect, it } from "vitest";
import {
  hasActiveFilters,
  normalizeSearch,
  pageHref,
  parseShowcaseQuery,
  parseUncheckedShowcaseQuery,
  sameFilters,
  selectionKey,
  showcaseHref,
  withoutAllFilters,
  withoutFilter,
  withoutSearch,
  withoutSearchAndFilters,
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
  technology: [
    { value: "react", label: "React" },
    { value: "next_js", label: "Next.js" },
  ],
  // Sprint seçenekleri en yeni sprint önce gelir (queries.ts · listShowcaseFilterOptions).
  sprint: [
    { value: "12", label: "Sprint 3" },
    { value: "7", label: "Sprint 2" },
  ],
  // Dönem seçenekleri en yeni dönem önce gelir, yalnızca Yayında ürünü olanlar (T-095).
  period: [
    { value: "00000000-0000-4000-8000-0000000000a1", label: "2026", count: 3 },
    { value: "00000000-0000-4000-8000-0000000000a2", label: "2025", count: 1 },
  ],
};

const empty: ShowcaseQuery = {
  q: "",
  category: [],
  maturity: [],
  platform: [],
  source: [],
  technology: [],
  sprint: [],
  period: [],
  sort: "newest",
  page: 1,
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

  it("teknolojiyi çoklu seçimle okur, sözlük sırasına dizer, bilinmeyen kodu atar (T-061)", () => {
    expect(
      parseShowcaseQuery({ technology: ["next_js", "yok", "react", "next_js", "web"] }, options),
    ).toEqual({ ...empty, technology: ["react", "next_js"] });
  });

  it("sprinti çoklu seçimle okur, seçenek sırasına dizer, listede olmayan kimliği atar (T-061)", () => {
    expect(
      parseShowcaseQuery({ sprint: ["7", "99", "12", "7", "abc", "web", "07"] }, options),
    ).toEqual({ ...empty, sprint: ["12", "7"] });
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

  it("Filtreleri Temizle aramayı korur", () => {
    expect(withoutAllFilters({ ...query, q: "harita" })).toBe("/?q=harita&sort=name");
  });

  it("teknoloji seçimi adrese yazılır, okunan adres aynı adresi üretir (T-061, AC-3.4.1-03)", () => {
    const href = "/?q=harita&category=web&technology=react&technology=next_js&sort=name";
    const params = new URLSearchParams(href.slice(2));
    const raw = Object.fromEntries([...params.keys()].map((k) => [k, params.getAll(k)]));
    expect(showcaseHref(parseShowcaseQuery(raw, options))).toBe(href);
  });

  it("teknoloji etiketi tek değeri kaldırır; temizle ve sıfırla teknolojiyi de kaldırır", () => {
    const withTech: ShowcaseQuery = { ...query, technology: ["react", "next_js"] };
    expect(withoutFilter(withTech, "technology", "react")).toBe(
      "/?category=web&category=mobile&maturity=beta&technology=next_js&sort=name",
    );
    expect(withoutAllFilters(withTech)).toBe("/?sort=name");
    expect(withoutSearchAndFilters({ ...withTech, q: "harita" })).toBe("/?sort=name");
    expect(hasActiveFilters({ ...empty, technology: ["react"] })).toBe(true);
  });

  it("sprint seçimi adrese yazılır, okunan adres aynı adresi üretir (T-061, AC-3.4.1-03)", () => {
    const href = "/?source=hackathon&technology=react&sprint=12&sprint=7&sort=name";
    const params = new URLSearchParams(href.slice(2));
    const raw = Object.fromEntries([...params.keys()].map((k) => [k, params.getAll(k)]));
    expect(showcaseHref(parseShowcaseQuery(raw, options))).toBe(href);
  });

  it("sprint etiketi tek değeri kaldırır; temizle ve sıfırla sprinti de kaldırır", () => {
    const withSprint: ShowcaseQuery = { ...query, sprint: ["12", "7"] };
    expect(withoutFilter(withSprint, "sprint", "12")).toBe(
      "/?category=web&category=mobile&maturity=beta&sprint=7&sort=name",
    );
    expect(withoutAllFilters(withSprint)).toBe("/?sort=name");
    expect(withoutSearchAndFilters({ ...withSprint, q: "harita" })).toBe("/?sort=name");
    expect(hasActiveFilters({ ...empty, sprint: ["12"] })).toBe(true);
  });

  it("dönemi tekli ve çoklu okur, seçenek sırasına dizer, listede olmayanı atar (T-095)", () => {
    expect(parseShowcaseQuery({ period: "00000000-0000-4000-8000-0000000000a2" }, options)).toEqual(
      { ...empty, period: ["00000000-0000-4000-8000-0000000000a2"] },
    );
    expect(
      parseShowcaseQuery(
        {
          period: [
            "00000000-0000-4000-8000-0000000000a2",
            "yok",
            "00000000-0000-4000-8000-0000000000a1",
            "00000000-0000-4000-8000-0000000000a2",
          ],
        },
        options,
      ),
    ).toEqual({
      ...empty,
      period: ["00000000-0000-4000-8000-0000000000a1", "00000000-0000-4000-8000-0000000000a2"],
    });
  });

  it("dönem seçimi period parametresiyle adrese yazılır, okunan adres aynı adresi üretir (T-095)", () => {
    const href =
      "/?category=web&period=00000000-0000-4000-8000-0000000000a1&period=00000000-0000-4000-8000-0000000000a2";
    const params = new URLSearchParams(href.slice(2));
    const raw = Object.fromEntries([...params.keys()].map((k) => [k, params.getAll(k)]));
    expect(showcaseHref(parseShowcaseQuery(raw, options))).toBe(href);
    expect(showcaseHref({ ...empty, period: ["00000000-0000-4000-8000-0000000000a1"] })).toBe(
      "/?period=00000000-0000-4000-8000-0000000000a1",
    );
  });

  it("dönem etiketi tek değeri kaldırır; temizle ve sıfırla dönemi de kaldırır (T-095)", () => {
    const withPeriod: ShowcaseQuery = {
      ...empty,
      q: "harita",
      period: ["00000000-0000-4000-8000-0000000000a1", "00000000-0000-4000-8000-0000000000a2"],
    };
    expect(withoutFilter(withPeriod, "period", "00000000-0000-4000-8000-0000000000a1")).toBe(
      "/?q=harita&period=00000000-0000-4000-8000-0000000000a2",
    );
    expect(withoutAllFilters(withPeriod)).toBe("/?q=harita");
    expect(withoutSearchAndFilters(withPeriod)).toBe("/");
    expect(hasActiveFilters({ ...empty, period: ["00000000-0000-4000-8000-0000000000a1"] })).toBe(
      true,
    );
  });

  it("aktif filtre varlığını sıralamadan bağımsız söyler", () => {
    expect(hasActiveFilters(query)).toBe(true);
    expect(hasActiveFilters({ ...empty, sort: "updated" })).toBe(false);
  });
});

describe("arama metni (US-3.4.2)", () => {
  it("boşlukları teke indirir, baştaki ve sondaki boşluğu atar", () => {
    expect(normalizeSearch("  İstanbul \t  rehberi \n")).toBe("İstanbul rehberi");
    expect(normalizeSearch("   ")).toBe("");
    expect(normalizeSearch(undefined)).toBe("");
  });

  it("en fazla 100 karakter tutar; sınırı harf sayısıyla uygular", () => {
    expect(normalizeSearch("a".repeat(150))).toHaveLength(100);
    expect(Array.from(normalizeSearch("ş".repeat(100) + "ğ"))).toHaveLength(100);
    expect(normalizeSearch("😀".repeat(101))).toBe("😀".repeat(100));
  });

  it("büyük/küçük harfi ve Türkçe harfleri değiştirmez (eşleştirme veritabanında)", () => {
    expect(normalizeSearch("ISTANBUL")).toBe("ISTANBUL");
    expect(normalizeSearch("ıstanbul")).toBe("ıstanbul");
  });

  it("adresten ilk q değerini okur, filtrelerle birlikte döner", () => {
    expect(parseShowcaseQuery({ q: ["  harita  ", "yok"], category: "web" }, options)).toEqual({
      ...empty,
      q: "harita",
      category: ["web"],
    });
  });

  it("aramayı filtrelerle birlikte adrese yazar; boş arama yazılmaz (AC-3.4.2-03)", () => {
    expect(showcaseHref({ ...empty, q: "İstanbul rehberi", category: ["web"], sort: "name" })).toBe(
      "/?q=%C4%B0stanbul+rehberi&category=web&sort=name",
    );
    expect(showcaseHref({ ...empty, q: "" })).toBe("/");
  });

  it("adresten okunan arama aynı adresi üretir (yenileme ve paylaşım)", () => {
    const href = "/?q=%C4%B0stanbul+rehberi&category=web&sort=updated";
    const params = new URLSearchParams(href.slice(2));
    const raw = Object.fromEntries([...params.keys()].map((k) => [k, params.getAll(k)]));
    expect(showcaseHref(parseShowcaseQuery(raw, options))).toBe(href);
  });

  it("Aramayı ve Filtreleri Sıfırla arama ve filtreleri kaldırır, sıralamayı korur (AC-3.4.2-02)", () => {
    const query: ShowcaseQuery = { ...empty, q: "harita", maturity: ["beta"], sort: "updated" };
    expect(withoutSearchAndFilters(query)).toBe("/?sort=updated");
    expect(withoutSearchAndFilters({ ...query, sort: "newest" })).toBe("/");
  });

  it("arama etiketi yalnızca aramayı kaldırır", () => {
    expect(withoutSearch({ ...empty, q: "harita", category: ["web"] })).toBe("/?category=web");
  });

  it("form anahtarı arama metnine bağlı değildir", () => {
    const query: ShowcaseQuery = { ...empty, category: ["web"] };
    expect(selectionKey({ ...query, q: "har" })).toBe(selectionKey({ ...query, q: "harita" }));
    expect(selectionKey(query)).not.toBe(selectionKey({ ...query, sort: "name" }));
  });
});

describe("sayfa numarası (AC-3.3.1-01)", () => {
  const parse = (page: string | string[] | undefined) => parseShowcaseQuery({ page }, options).page;

  it("adresteki sayfa numarasını okur, yoksa 1. sayfadır", () => {
    expect(parse("3")).toBe(3);
    expect(parse(undefined)).toBe(1);
    expect(parse(["4", "5"])).toBe(4);
  });

  it("sayı olmayan, sıfır, negatif, ondalıklı ve güvenli sınırı aşan değeri 1 sayar", () => {
    for (const bad of ["", "abc", "0", "-2", "1.5", "2e3", " 2", "99999999999999999999"]) {
      expect(parse(bad)).toBe(1);
    }
  });

  it("1. sayfayı adrese yazmaz, sonrakini yazar; okunan adres aynı adresi üretir", () => {
    expect(showcaseHref({ ...empty, page: 1 })).toBe("/");
    expect(showcaseHref({ ...empty, page: 2 })).toBe("/?page=2");
    const href = "/?q=harita&category=web&sort=name&page=3";
    const params = new URLSearchParams(href.slice(2));
    const raw = Object.fromEntries([...params.keys()].map((k) => [k, params.getAll(k)]));
    expect(showcaseHref(parseShowcaseQuery(raw, options))).toBe(href);
  });

  it("sayfa adresi arama, filtre ve sıralamayı korur", () => {
    const query: ShowcaseQuery = {
      ...empty,
      q: "harita",
      category: ["web"],
      sort: "name",
      page: 2,
    };
    expect(pageHref(query, 3)).toBe("/?q=harita&category=web&sort=name&page=3");
    expect(pageHref(query, 1)).toBe("/?q=harita&category=web&sort=name");
  });

  it("filtre, arama ya da sıfırlama adresleri 1. sayfaya döner", () => {
    const query: ShowcaseQuery = { ...empty, q: "harita", category: ["web", "mobile"], page: 4 };
    expect(withoutFilter(query, "category", "web")).toBe("/?q=harita&category=mobile");
    expect(withoutAllFilters(query)).toBe("/?q=harita");
    expect(withoutSearch(query)).toBe("/?category=web&category=mobile");
    expect(withoutSearchAndFilters(query)).toBe("/");
  });

  it("form anahtarı sayfa numarasına bağlı değildir", () => {
    expect(selectionKey({ ...empty, page: 2 })).toBe(selectionKey(empty));
  });
});

describe("sözlüğü beklemeden okunan seçim (AC-3.4.2-02 · hız)", () => {
  it("değerleri doğrulamadan, tekrarsız okur; arama, sıralama ve sayfa aynı kuralla", () => {
    expect(
      parseUncheckedShowcaseQuery({
        q: "  QA  ",
        category: ["web", "web", "yok"],
        technology: "react",
        sort: "name",
        page: "2",
      }),
    ).toEqual({
      ...empty,
      q: "QA",
      category: ["web", "yok"],
      technology: ["react"],
      sort: "name",
      page: 2,
    });
  });

  it("çok sayıda ya da uzun değerde null döner (çağıran sözlüğü bekler)", () => {
    const many = Array.from({ length: 51 }, (_, i) => `c${i}`);
    expect(parseUncheckedShowcaseQuery({ category: many })).toBeNull();
    expect(parseUncheckedShowcaseQuery({ category: ["x".repeat(65)] })).toBeNull();
    expect(parseUncheckedShowcaseQuery({ category: many.slice(0, 50) })).not.toBeNull();
  });

  it("adresteki her değer sözlükteyse doğrulanmış seçimle aynıdır", () => {
    const raw = { category: ["mobile", "web"], technology: ["react"], q: "a" };
    const unchecked = parseUncheckedShowcaseQuery(raw)!;
    expect(sameFilters(unchecked, parseShowcaseQuery(raw, options))).toBe(true);
  });

  it("sayı olmayan sprint değeri sorguya gitmez; seçim doğrulanmış seçimle aynı kalır", () => {
    const raw = { sprint: ["12", "abc", "-1", "0", "1.5", "07", "9".repeat(16)] };
    const unchecked = parseUncheckedShowcaseQuery(raw)!;
    expect(unchecked.sprint).toEqual(["12"]);
    expect(sameFilters(unchecked, parseShowcaseQuery(raw, options))).toBe(true);
  });

  it("uuid olmayan dönem değeri sorguya gitmez; seçim doğrulanmış seçimle aynı kalır (T-095)", () => {
    const raw = {
      period: [
        "00000000-0000-4000-8000-0000000000a1",
        "abc",
        "12",
        "00000000-0000-4000-8000-0000000000a1x",
        "' or 1=1",
      ],
    };
    const unchecked = parseUncheckedShowcaseQuery(raw)!;
    expect(unchecked.period).toEqual(["00000000-0000-4000-8000-0000000000a1"]);
    expect(sameFilters(unchecked, parseShowcaseQuery(raw, options))).toBe(true);
  });

  it("listede olmayan sprint kimliği varsa seçim farklıdır (çağıran sözlüğü bekler)", () => {
    const raw = { sprint: ["12", "99"] };
    const unchecked = parseUncheckedShowcaseQuery(raw)!;
    expect(unchecked.sprint).toEqual(["12", "99"]);
    expect(sameFilters(unchecked, parseShowcaseQuery(raw, options))).toBe(false);
  });

  it("bilinmeyen değer atıldıysa seçim farklıdır", () => {
    const raw = { category: ["web", "yok"] };
    const unchecked = parseUncheckedShowcaseQuery(raw)!;
    expect(sameFilters(unchecked, parseShowcaseQuery(raw, options))).toBe(false);
  });

  it("sameFilters sırayı önemsemez, arama ve sıralamaya bakmaz", () => {
    expect(
      sameFilters(
        { ...empty, category: ["web", "mobile"], q: "a" },
        { ...empty, category: ["mobile", "web"], sort: "name" },
      ),
    ).toBe(true);
    expect(sameFilters({ ...empty, source: ["hackathon"] }, empty)).toBe(false);
  });
});
