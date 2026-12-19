import { describe, expect, it } from "vitest";
import {
  checkProductSubmission,
  clampToLimit,
  countChars,
  isMaturityAllowed,
  LIVE_MATURITY,
  MATURITY_LIVE_LOCKED_VIDEO_ERROR,
  MATURITY_LIVE_LOCKED_ERROR,
  parseProductDraft,
  parseProductForSubmission,
  SLUG_LIMITS,
  SPRINT_INVALID_ERROR,
  sprintViolation,
  SUPPORT_EMAIL_FORMAT_ERROR,
  SUPPORT_EMAIL_MAX,
  toAllowedCodes,
  type AllowedCodes,
} from "./schemas";
import type { ProductDraft } from "./types";

// Sentetik seçenekler: testte veritabanı değerleri tekrar yazılmaz.
const ALLOWED: AllowedCodes = {
  category: ["cat_a", "cat_b"],
  platforms: ["plat_a", "plat_b"],
  source: ["src_a", "sprint_case"],
  partner_id: ["partner-1"],
  technologies: ["t1", "t2", "t3", "t4", "t5", "t6"],
  maturity: ["demo", "beta", "live", "discontinued"],
  sprint_id: [4, 3],
};

/** "Yayında" kuralı için ürün bilgisi (AC-1.4.1-02). */
const NO_LINK = { hasLiveEligibleLink: false };
const WITH_LINK = { hasLiveEligibleLink: true };

function form(values: Record<string, string | string[]>) {
  const fd = new FormData();
  Object.entries(values).forEach(([k, v]) =>
    Array.isArray(v) ? v.forEach((item) => fd.append(k, item)) : fd.set(k, v),
  );
  return fd;
}

const chars = (n: number) => "a".repeat(n);

function parseOk(values: Record<string, string | string[]>) {
  const r = parseProductDraft(form(values), ALLOWED, NO_LINK);
  if (!r.ok) throw new Error(`beklenmeyen hata: ${JSON.stringify(r.fieldErrors)}`);
  return r.data;
}

const VALID_DRAFT: ProductDraft = {
  name: chars(3),
  summary: chars(20),
  description: chars(300),
  category: "cat_a",
  platforms: ["plat_a"],
  source: "src_a",
  slug: "urun-adi",
  partner_id: null,
  sprint_id: null,
  technologies: [],
  maturity: null,
  support_email: null,
};

describe("parseProductDraft · taslak seviyesi", () => {
  it("boş formu kabul eder: zorunluluk ve alt sınır aranmaz (AC-1.1.1-05)", () => {
    expect(parseOk({})).toEqual({
      name: null,
      summary: null,
      description: null,
      category: null,
      platforms: [],
      source: null,
      slug: null,
      partner_id: null,
      sprint_id: null,
      technologies: [],
      maturity: null,
      support_email: null,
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
    const r = parseProductDraft(form({ [field]: chars(over) }), ALLOWED, NO_LINK);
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
    expect(parseProductDraft(form({ name: value }), ALLOWED, NO_LINK).ok).toBe(false);
  });

  it("textarea'dan gelen \\r\\n satır sonunu tek karakter sayar", () => {
    const description = `${chars(1499)}\r\n${chars(1500)}`;
    expect(parseOk({ description }).description).toHaveLength(3000);
  });

  it("listede olmayan kategori, platform, kaynak ve partneri reddeder", () => {
    const r = parseProductDraft(
      form({ category: "yok", platforms: ["yok"], source: "yok", partner_id: "yok" }),
      ALLOWED,
      NO_LINK,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.fieldErrors).sort()).toEqual([
        "category",
        "partner_id",
        "platforms",
        "source",
      ]);
    }
  });

  it("çoklu platform seçimini kabul eder ve tekrarları birleştirir (T-001 · AC-1.1.1-01/02)", () => {
    expect(parseOk({ platforms: ["plat_a", "plat_b", "plat_a"] }).platforms).toEqual([
      "plat_a",
      "plat_b",
    ]);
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
      NO_LINK,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.technologies).toBeDefined();
  });

  it("listede olmayan teknolojiyi reddeder", () => {
    const r = parseProductDraft(form({ technologies: ["t1", "yok"] }), ALLOWED, NO_LINK);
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
      "platforms",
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

describe("parseProductDraft · sprint (T-001)", () => {
  it("kaynak sprint_case iken başlamış sprint id'si sayıya çevrilir", () => {
    expect(parseOk({ source: "sprint_case", sprint_id: "4" }).sprint_id).toBe(4);
  });

  it("taslakta isteğe bağlı: sprint_case + boş → null", () => {
    expect(parseOk({ source: "sprint_case", sprint_id: "" }).sprint_id).toBeNull();
  });

  it("kaynak sprint_case değilse gelen değer yok sayılır (null)", () => {
    expect(parseOk({ source: "src_a", sprint_id: "4" }).sprint_id).toBeNull();
    expect(parseOk({ sprint_id: "4" }).sprint_id).toBeNull();
  });

  it.each(["99", "0", "-1", "4.5", "abc", "99999999999999999"])(
    "geçersiz ya da listede olmayan değer reddedilir: %s",
    (value) => {
      const r = parseProductDraft(
        form({ source: "sprint_case", sprint_id: value }),
        ALLOWED,
        NO_LINK,
      );
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.fieldErrors.sprint_id).toBe(SPRINT_INVALID_ERROR);
    },
  );

  it("liste okunamadıysa (null) yalnız biçim aranır; kural DB'de", () => {
    const r = parseProductDraft(
      form({ source: "sprint_case", sprint_id: "99" }),
      { ...ALLOWED, sprint_id: null },
      NO_LINK,
    );
    expect(r.ok && r.data.sprint_id).toBe(99);
  });
});

describe("sprintViolation", () => {
  it("sprint kaynaklı 23514'ü ayırır", () => {
    expect(
      sprintViolation({ code: "23514", message: "sprint bulunamadı ya da henüz başlamadı" }),
    ).toBe("invalid");
    expect(
      sprintViolation({ code: "23514", message: "Sprint case kaynağında sprint zorunludur" }),
    ).toBe("required");
  });

  it("diğer 23514'ler ve diğer kodlar null", () => {
    expect(
      sprintViolation({
        code: "23514",
        message: "bir üründe en fazla 5 teknoloji etiketi olabilir",
      }),
    ).toBeNull();
    expect(sprintViolation({ code: "22023", message: "sprint" })).toBeNull();
    expect(sprintViolation(null)).toBeNull();
  });
});

describe("toAllowedCodes", () => {
  it("seçeneklerin değerlerini alana göre çıkarır", () => {
    const codes = toAllowedCodes({
      sprints: null,
      categories: [{ value: "c", label: "C" }],
      platforms: [],
      sources: [],
      partners: [{ value: "p", label: "P" }],
      technologies: [],
      maturity_levels: [{ value: "beta", label: "Beta", description: null }],
    });
    expect(codes.category).toEqual(["c"]);
    expect(codes.partner_id).toEqual(["p"]);
    expect(codes.maturity).toEqual(["beta"]);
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
    expect(parseProductDraft(form({ name: `${atLimit}İ` }), ALLOWED, NO_LINK).ok).toBe(false);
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

describe("slug · uzunluk sınırı (3–60)", () => {
  it("sınır değerleri tek yerde: 3–60", () => {
    expect(SLUG_LIMITS).toEqual({ min: 3, max: 60 });
  });

  it("taslak: 60 karakter geçer, 61 reddedilir; alt sınır aranmaz", () => {
    expect(parseOk({ slug: chars(60) }).slug).toHaveLength(60);
    expect(parseOk({ slug: chars(2) }).slug).toBe(chars(2));
    const r = parseProductDraft(form({ slug: chars(61) }), ALLOWED, NO_LINK);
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

describe("slug · biçim (AC-1.1.1-06)", () => {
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
    const r = parseProductDraft(form({ slug }), ALLOWED, NO_LINK);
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
    platforms: ["plat_a"],
    source: "src_a",
    slug: "urun-adi",
  };

  it("tam ve geçerli formu kabul eder, normalleştirilmiş veriyi döndürür", () => {
    const r = parseProductForSubmission(
      form({ ...VALID_FORM, name: "  Ürün  " }),
      ALLOWED,
      NO_LINK,
    );
    expect(r).toEqual({ ok: true, data: { ...VALID_DRAFT, name: "Ürün" } });
  });

  it("boş formda bütün zorunlu alanlar için hata döner", () => {
    const r = parseProductForSubmission(form({}), ALLOWED, NO_LINK);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.fieldErrors).sort()).toEqual([
        "category",
        "description",
        "name",
        "platforms",
        "slug",
        "source",
        "summary",
      ]);
    }
  });

  it("alt sınırın altındaki metni reddeder", () => {
    const r = parseProductForSubmission(
      form({ ...VALID_FORM, summary: chars(19) }),
      ALLOWED,
      NO_LINK,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.summary).toContain("20");
  });

  it("üst sınırı ve sabit listeyi taslak kurallarıyla denetler (ekran atlansa da)", () => {
    const r = parseProductForSubmission(
      form({ ...VALID_FORM, name: chars(61), category: "yok", technologies: ["yok"] }),
      ALLOWED,
      NO_LINK,
    );
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(Object.keys(r.fieldErrors).sort()).toEqual(["category", "name", "technologies"]);
  });

  it("geçersiz slug biçimini reddeder", () => {
    const r = parseProductForSubmission(
      form({ ...VALID_FORM, slug: "Ürün Adı" }),
      ALLOWED,
      NO_LINK,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.slug).toBeDefined();
  });
});

describe("destek e-postası (US-1.3.2 · AC-1.3.2-01/02)", () => {
  it("isteğe bağlıdır: boş ya da yalnızca boşluk null kaydedilir (silme)", () => {
    expect(parseOk({}).support_email).toBeNull();
    expect(parseOk({ support_email: "   " }).support_email).toBeNull();
  });

  it.each(["ekip@ornek.com", "destek.ekibi+urun@alt.ornek.com.tr", "a@b.co"])(
    "geçerli biçimi kırparak kaydeder: %s",
    (email) => {
      expect(parseOk({ support_email: `  ${email}  ` }).support_email).toBe(email);
    },
  );

  it.each([
    "ekip",
    "ekip@",
    "@ornek.com",
    "ekip@ornek",
    "ekip @ornek.com",
    "ekip@ornek..com",
    "a@b@c.com",
  ])("geçersiz biçimi taslakta da reddeder: %s", (email) => {
    const r = parseProductDraft(form({ support_email: email }), ALLOWED, NO_LINK);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.support_email).toBe(SUPPORT_EMAIL_FORMAT_ERROR);
  });

  it(`en fazla ${SUPPORT_EMAIL_MAX} karakter kabul eder (RFC 5321, Tech Lead onaylı)`, () => {
    const domain = "@ornek.com";
    const atLimit = `${"a".repeat(SUPPORT_EMAIL_MAX - domain.length)}${domain}`;
    expect(parseOk({ support_email: atLimit }).support_email).toBe(atLimit);
    const r = parseProductDraft(form({ support_email: `a${atLimit}` }), ALLOWED, NO_LINK);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.support_email).toContain(String(SUPPORT_EMAIL_MAX));
  });

  it("gönderimde de isteğe bağlıdır, biçim yine aranır", () => {
    expect(checkProductSubmission(VALID_DRAFT).support_email).toBeUndefined();
    const r = parseProductForSubmission(form({ support_email: "yanlis" }), ALLOWED, NO_LINK);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.support_email).toBe(SUPPORT_EMAIL_FORMAT_ERROR);
  });
});

describe("olgunluk seviyesi · kodlar (US-1.4.1 · AC-1.4.1-01)", () => {
  it("isteğe bağlıdır: seçilmezse null, gönderimde de zorunlu değil", () => {
    expect(parseOk({}).maturity).toBeNull();
    expect(checkProductSubmission(VALID_DRAFT).maturity).toBeUndefined();
  });

  it.each(["demo", "beta", "discontinued"])("listedeki kodu kabul eder: %s", (code) => {
    expect(parseOk({ maturity: code }).maturity).toBe(code);
  });

  it.each(["yok", "published"])(
    "listede olmayan kodu reddeder (ürün durum kodu olgunluk yerine geçmez): %s",
    (code) => {
      const r = parseProductDraft(form({ maturity: code }), ALLOWED, WITH_LINK);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.fieldErrors.maturity).toMatch(/Listeden geçerli/);
    },
  );
});

describe("olgunluk seviyesi · “Yayında” kuralı (AC-1.4.1-02)", () => {
  it("isMaturityAllowed: live yalnızca uygun bağlantı varsa; diğerleri ve boş her zaman", () => {
    expect(isMaturityAllowed(LIVE_MATURITY, WITH_LINK)).toBe(true);
    expect(isMaturityAllowed(LIVE_MATURITY, NO_LINK)).toBe(false);
    expect(isMaturityAllowed("beta", NO_LINK)).toBe(true);
    expect(isMaturityAllowed(null, NO_LINK)).toBe(true);
  });

  it("uygun bağlantısı olan üründe live kaydedilir", () => {
    const r = parseProductDraft(form({ maturity: "live" }), ALLOWED, WITH_LINK);
    expect(r.ok && r.data.maturity).toBe("live");
  });

  it("bağlantısı olmayan ya da yeni üründe live reddedilir (ekran atlansa da)", () => {
    const r = parseProductDraft(form({ maturity: "live" }), ALLOWED, NO_LINK);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.maturity).toBe(MATURITY_LIVE_LOCKED_ERROR);
  });

  it("gönderim seviyesinde de aranır", () => {
    const r = parseProductForSubmission(form({ maturity: "live" }), ALLOWED, NO_LINK);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.maturity).toBe(MATURITY_LIVE_LOCKED_ERROR);
  });
});

describe("birime göre zorunlu alanlar (T-157)", () => {
  // cat_a Yazılım, cat_b Animasyon; cat_c yalnızca listede (birimsiz → Yazılım).
  const UNITS: AllowedCodes = {
    ...ALLOWED,
    category: [...ALLOWED.category, "cat_c"],
    categoryUnits: { cat_a: "yazilim", cat_b: "animasyon", cat_c: null },
  };
  const FULL = {
    name: "Ürün adı",
    summary: chars(25),
    description: chars(300),
    source: "src_a",
    slug: "urun-adi",
  };

  it.each([
    ["cat_a", true],
    ["cat_c", true],
    ["cat_b", false],
  ])("%s kategorisinde platform zorunlu: %s", (category, required) => {
    const r = parseProductForSubmission(form({ ...FULL, category }), UNITS, NO_LINK);
    expect(r.ok).toBe(!required);
    if (!r.ok) expect(Object.keys(r.fieldErrors)).toEqual(["platforms"]);
  });

  it("checkProductSubmission birim verilmezse Yazılım sayar", () => {
    const draft = { ...VALID_DRAFT, platforms: [] };
    expect(checkProductSubmission(draft).platforms).toBeDefined();
    expect(checkProductSubmission(draft, "yeni_medya").platforms).toBeUndefined();
    expect(checkProductSubmission(draft, "animasyon").platforms).toBeUndefined();
    expect(checkProductSubmission(draft, "yazilim").platforms).toBeDefined();
  });

  it("gizli kalan kayıtlı platformlar silinmez: formdan geldiği gibi taslağa geçer", () => {
    const r = parseProductDraft(form({ category: "cat_b", platforms: ["plat_a"] }), UNITS, NO_LINK);
    expect(r.ok && r.data.platforms).toEqual(["plat_a"]);
  });

  it("isMaturityAllowed: video yalnız Yeni Medya ve Animasyon'da live'ı açar", () => {
    const video = { hasLiveEligibleLink: false, hasValidVideo: true };
    expect(isMaturityAllowed(LIVE_MATURITY, { ...video, unit: "yeni_medya" })).toBe(true);
    expect(isMaturityAllowed(LIVE_MATURITY, { ...video, unit: "animasyon" })).toBe(true);
    expect(isMaturityAllowed(LIVE_MATURITY, { ...video, unit: "yazilim" })).toBe(false);
    expect(isMaturityAllowed(LIVE_MATURITY, { ...video, unit: null })).toBe(false);
    expect(isMaturityAllowed(LIVE_MATURITY, { ...NO_LINK, unit: "animasyon" })).toBe(false);
  });

  it("taslakta live kuralı formda seçilen kategorinin birimine göredir", () => {
    const context = { hasLiveEligibleLink: false, hasValidVideo: true };
    const animation = parseProductDraft(
      form({ category: "cat_b", maturity: "live" }),
      UNITS,
      context,
    );
    expect(animation.ok).toBe(true);
    const software = parseProductDraft(
      form({ category: "cat_a", maturity: "live" }),
      UNITS,
      context,
    );
    expect(!software.ok && software.fieldErrors.maturity).toBe(MATURITY_LIVE_LOCKED_ERROR);
    const noVideo = parseProductDraft(
      form({ category: "cat_b", maturity: "live" }),
      UNITS,
      NO_LINK,
    );
    expect(!noVideo.ok && noVideo.fieldErrors.maturity).toBe(MATURITY_LIVE_LOCKED_VIDEO_ERROR);
  });
});
