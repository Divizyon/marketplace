import { describe, expect, it } from "vitest";
import {
  checkProductSubmission,
  clampToLimit,
  countChars,
  parseProductDraft,
  parseProductForSubmission,
  SLUG_LIMITS,
  toAllowedCodes,
  type AllowedCodes,
} from "./schemas";
import type { ProductDraft } from "./types";

// Sentetik seçenekler: testte veritabanı değerleri tekrar yazılmaz.
const ALLOWED: AllowedCodes = {
  category: ["cat_a", "cat_b"],
  platform: ["plat_a"],
  source: ["src_a"],
  partner_id: ["partner-1"],
  technologies: ["t1", "t2", "t3", "t4", "t5", "t6"],
};

function form(values: Record<string, string | string[]>) {
  const fd = new FormData();
  Object.entries(values).forEach(([k, v]) =>
    Array.isArray(v) ? v.forEach((item) => fd.append(k, item)) : fd.set(k, v),
  );
  return fd;
}

const chars = (n: number) => "a".repeat(n);

function parseOk(values: Record<string, string | string[]>) {
  const r = parseProductDraft(form(values), ALLOWED);
  if (!r.ok) throw new Error(`beklenmeyen hata: ${JSON.stringify(r.fieldErrors)}`);
  return r.data;
}

const VALID_DRAFT: ProductDraft = {
  name: chars(3),
  summary: chars(20),
  description: chars(300),
  category: "cat_a",
  platform: "plat_a",
  source: "src_a",
  slug: "urun-adi",
  partner_id: null,
  technologies: [],
};

describe("parseProductDraft · taslak seviyesi", () => {
  it("boş formu kabul eder: zorunluluk ve alt sınır aranmaz (AC-1.1.1-05)", () => {
    expect(parseOk({})).toEqual({
      name: null,
      summary: null,
      description: null,
      category: null,
      platform: null,
      source: null,
      slug: null,
      partner_id: null,
      technologies: [],
    });
  });

  it("alt sınırın altındaki değeri taslakta kabul eder", () => {
    expect(parseOk({ name: chars(2) }).name).toBe(chars(2));
  });

  it.each([
    ["name", 60, 61],
    ["summary", 120, 121],
    ["description", 3000, 3001],
  ])("%s: %i karakter geçer, %i karakter reddedilir", (field, max, over) => {
    expect(parseOk({ [field]: chars(max) })[field as "name"]).toHaveLength(max);
    const r = parseProductDraft(form({ [field]: chars(over) }), ALLOWED);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors[field as "name"]).toContain(String(max));
  });

  it("baş/son boşluğu kırpar, kırpılmış hali sınıra sayar (AC-1.1.1-04)", () => {
    expect(parseOk({ name: `   ${chars(60)}   ` }).name).toBe(chars(60));
    expect(parseOk({ name: "   " }).name).toBeNull();
  });

  it("boşluk ve noktalamayı sayıma dahil eder", () => {
    const value = `${"a, b. ".repeat(10)}!`; // 6 × 10 + 1: aradaki boşluklar ve noktalama dahil
    expect(countChars(value)).toBe(61);
    expect(parseProductDraft(form({ name: value }), ALLOWED).ok).toBe(false);
  });

  it("textarea'dan gelen \\r\\n satır sonunu tek karakter sayar", () => {
    const description = `${chars(1499)}\r\n${chars(1500)}`;
    expect(parseOk({ description }).description).toHaveLength(3000);
  });

  it("listede olmayan kategori, platform, kaynak ve partneri reddeder", () => {
    const r = parseProductDraft(
      form({ category: "yok", platform: "yok", source: "yok", partner_id: "yok" }),
      ALLOWED,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.fieldErrors).sort()).toEqual([
        "category",
        "partner_id",
        "platform",
        "source",
      ]);
    }
  });

  it("partner isteğe bağlıdır; geçerli seçimleri kabul eder", () => {
    const data = parseOk({ category: "cat_b", partner_id: "partner-1" });
    expect(data.category).toBe("cat_b");
    expect(data.partner_id).toBe("partner-1");
    expect(parseOk({ partner_id: "" }).partner_id).toBeNull();
  });

  it("en fazla 5 teknoloji kabul eder, 6'yı reddeder; tekrarları birleştirir", () => {
    expect(parseOk({ technologies: ["t1", "t2", "t3", "t4", "t5"] }).technologies).toHaveLength(5);
    expect(parseOk({ technologies: ["t1", "t1"] }).technologies).toEqual(["t1"]);
    const r = parseProductDraft(
      form({ technologies: ["t1", "t2", "t3", "t4", "t5", "t6"] }),
      ALLOWED,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.technologies).toBeDefined();
  });

  it("listede olmayan teknolojiyi reddeder", () => {
    const r = parseProductDraft(form({ technologies: ["t1", "yok"] }), ALLOWED);
    expect(r.ok).toBe(false);
  });
});

describe("checkProductSubmission · gönderim seviyesi", () => {
  it("tam ve sınırlar içindeki taslakta hata döndürmez", () => {
    expect(checkProductSubmission(VALID_DRAFT)).toEqual({});
  });

  it("eksik zorunlu alanları listeler; partner ve teknoloji isteğe bağlıdır", () => {
    const errors = checkProductSubmission(parseOk({}));
    expect(Object.keys(errors).sort()).toEqual([
      "category",
      "description",
      "name",
      "platform",
      "slug",
      "source",
      "summary",
    ]);
  });

  it.each([
    ["name", 2, 3],
    ["summary", 19, 20],
    ["description", 299, 300],
  ])("%s: %i karakter kısa sayılır, %i karakter geçer", (field, under, min) => {
    expect(
      checkProductSubmission({ ...VALID_DRAFT, [field]: chars(under) })[field as "name"],
    ).toContain(String(min));
    expect(checkProductSubmission({ ...VALID_DRAFT, [field]: chars(min) })).toEqual({});
  });
});

describe("toAllowedCodes", () => {
  it("seçeneklerin değerlerini alana göre çıkarır", () => {
    const codes = toAllowedCodes({
      categories: [{ value: "c", label: "C" }],
      platforms: [],
      sources: [],
      partners: [{ value: "p", label: "P" }],
      technologies: [],
    });
    expect(codes.category).toEqual(["c"]);
    expect(codes.partner_id).toEqual(["p"]);
  });
});

describe("karakter sayımı", () => {
  it("ayrık yazılmış Türkçe harfi (NFD) tek karakter sayar ve NFC olarak saklar", () => {
    const nfd = "üş"; // ü ş
    expect(countChars(nfd)).toBe(2);
    expect(parseOk({ name: `${nfd}a` }).name).toBe("üşa");
  });

  it("emojiyi tek karakter sayar (Postgres char_length ile aynı)", () => {
    expect(countChars("🚀")).toBe(1);
    expect(parseOk({ name: "🚀".repeat(60) }).name).toBe("🚀".repeat(60));
  });

  it("Türkçe büyük/küçük harfleri olduğu gibi korur", () => {
    expect(parseOk({ name: "İstanbul ıstanbul ISTANBUL" }).name).toBe("İstanbul ıstanbul ISTANBUL");
  });

  it.each(["İstanbul", "istanbul", "ISTANBUL", "ıstanbul"])(
    "%s: İ/ı/I/i tek karakter sayılır (8)",
    (value) => {
      expect(countChars(value)).toBe(8);
      expect(countChars(`  ${value}  `)).toBe(8);
      expect(parseOk({ name: `  ${value}  ` }).name).toBe(value);
    },
  );

  it("İ ve ı ile sınırdaki ad geçer, bir fazlası reddedilir", () => {
    const atLimit = "İı".repeat(30); // 60 karakter
    expect(countChars(atLimit)).toBe(60);
    expect(parseOk({ name: atLimit }).name).toBe(atLimit);
    expect(parseProductDraft(form({ name: `${atLimit}İ` }), ALLOWED).ok).toBe(false);
  });
});

describe("clampToLimit · yazarken/yapıştırırken sınır", () => {
  it("sınır içindeki metne dokunmaz", () => {
    expect(clampToLimit("abc", 3)).toBe("abc");
  });

  it("baştaki ve sondaki boşluğu sınıra saymaz", () => {
    expect(clampToLimit(`  ${chars(60)}  `, 60)).toBe(`  ${chars(60)}  `);
  });

  it("aşan metni sondan keser; kırpılmış hali sınıra eşit olur", () => {
    const r = clampToLimit(`  ${chars(75)}`, 60);
    expect(r).toBe(`  ${chars(60)}`);
    expect(countChars(r)).toBe(60);
  });

  it("emojiyi ortasından bölmez", () => {
    expect(clampToLimit("🚀".repeat(5), 3)).toBe("🚀".repeat(3));
  });

  it.each([
    ["İstanbul", "İst"],
    ["istanbul", "ist"],
    ["ISTANBUL", "IST"],
    ["ıstanbul", "ıst"],
  ])("%s metnini harf dönüştürmeden keser → %s", (value, expected) => {
    expect(clampToLimit(value, 3)).toBe(expected);
    expect(clampToLimit(`  ${value}`, 3)).toBe(`  ${expected}`);
  });
});

describe("slug · uzunluk sınırı (varsayım: 3–60)", () => {
  it("sınır değerleri tek yerde: 3–60", () => {
    expect(SLUG_LIMITS).toEqual({ min: 3, max: 60 });
  });

  it("taslak: 60 karakter geçer, 61 reddedilir; alt sınır aranmaz", () => {
    expect(parseOk({ slug: chars(60) }).slug).toHaveLength(60);
    expect(parseOk({ slug: chars(2) }).slug).toBe(chars(2));
    const r = parseProductDraft(form({ slug: chars(61) }), ALLOWED);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.slug).toContain("60");
  });

  it.each([
    [2, "3"],
    [61, "60"],
  ])("gönderim: %i karakter reddedilir", (n, limit) => {
    expect(checkProductSubmission({ ...VALID_DRAFT, slug: chars(n) }).slug).toContain(limit);
  });

  it.each([3, 60])("gönderim: %i karakter geçer", (n) => {
    expect(checkProductSubmission({ ...VALID_DRAFT, slug: chars(n) })).toEqual({});
  });
});

describe("slug · biçim (AC-1.1.1-06, varsayım)", () => {
  it.each(["urun", "urun-adi", "a1-b2-c3", "abc", "2026-urun"])("%s geçerli", (slug) => {
    expect(parseOk({ slug }).slug).toBe(slug);
  });

  it.each([
    ["büyük harf", "Urun"],
    ["Türkçe karakter", "ürün-adı"],
    ["boşluk", "urun adi"],
    ["baştaki tire", "-urun"],
    ["sondaki tire", "urun-"],
    ["art arda tire", "urun--adi"],
    ["alt çizgi", "urun_adi"],
    ["noktalama", "urun.adi"],
    ["eğik çizgi", "urun/adi"],
  ])("%s reddedilir (%s)", (_case, slug) => {
    const r = parseProductDraft(form({ slug }), ALLOWED);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.slug).toMatch(/küçük harf/);
  });

  it("baş/son boşluğu kırpıp biçimi kırpılmış değere uygular", () => {
    expect(parseOk({ slug: "  urun-adi  " }).slug).toBe("urun-adi");
  });
});

describe("parseProductForSubmission · gönderim seviyesi (AC-1.1.1-07)", () => {
  const VALID_FORM = {
    name: chars(3),
    summary: chars(20),
    description: chars(300),
    category: "cat_a",
    platform: "plat_a",
    source: "src_a",
    slug: "urun-adi",
  };

  it("tam ve geçerli formu kabul eder, normalleştirilmiş veriyi döndürür", () => {
    const r = parseProductForSubmission(form({ ...VALID_FORM, name: "  Ürün  " }), ALLOWED);
    expect(r).toEqual({ ok: true, data: { ...VALID_DRAFT, name: "Ürün" } });
  });

  it("boş formda bütün zorunlu alanlar için hata döner", () => {
    const r = parseProductForSubmission(form({}), ALLOWED);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.fieldErrors).sort()).toEqual([
        "category",
        "description",
        "name",
        "platform",
        "slug",
        "source",
        "summary",
      ]);
    }
  });

  it("alt sınırın altındaki metni reddeder", () => {
    const r = parseProductForSubmission(form({ ...VALID_FORM, summary: chars(19) }), ALLOWED);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.summary).toContain("20");
  });

  it("üst sınırı ve sabit listeyi taslak kurallarıyla denetler (ekran atlansa da)", () => {
    const r = parseProductForSubmission(
      form({ ...VALID_FORM, name: chars(61), category: "yok", technologies: ["yok"] }),
      ALLOWED,
    );
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(Object.keys(r.fieldErrors).sort()).toEqual(["category", "name", "technologies"]);
  });

  it("geçersiz slug biçimini reddeder", () => {
    const r = parseProductForSubmission(form({ ...VALID_FORM, slug: "Ürün Adı" }), ALLOWED);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.slug).toBeDefined();
  });
});
