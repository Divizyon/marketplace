import { describe, expect, it } from "vitest";
import {
  MISSING_INFO_KINDS,
  MISSING_INFO_SCOPE,
  SHORT_DESCRIPTION_MIN_LENGTH,
  countMissingInfoFlags,
  hasAssignableMissingInfo,
  hasMissingInfo,
  isInMissingInfoScope,
  isSprintMissing,
  missingInfoFlags,
  missingInfoHref,
  missingInfoScopeNote,
  parseMissingInfoField,
  sprintRequirement,
  type MissingInfoInput,
} from "./missing-info";

const LONG = "a".repeat(SHORT_DESCRIPTION_MIN_LENGTH);
const OTHER = new Set(["other_sw", "other_hw"]);

const complete: MissingInfoInput = {
  source: "project",
  team_id: "t1",
  sprint_id: null,
  period_id: "p1",
  maturity: "demo",
  category: "web",
  description: LONG,
  has_cover: true,
};

const flags = (over: Partial<MissingInfoInput>) =>
  missingInfoFlags({ ...complete, ...over }, OTHER);

describe("sprint kuralı (T-169)", () => {
  it("sprint yalnız kaynak sprint_case iken zorunludur", () => {
    expect(sprintRequirement("sprint_case")).toBe("required");
    expect(sprintRequirement("project")).toBe("not_required");
    expect(sprintRequirement("partner_project")).toBe("not_required");
    expect(sprintRequirement(null)).toBe("no_source");
    expect(sprintRequirement("  ")).toBe("no_source");
  });

  it("eksik sprint yalnız sprint_case ve boş sprint_id birlikteyken sayılır", () => {
    expect(isSprintMissing("sprint_case", null)).toBe(true);
    expect(isSprintMissing("sprint_case", 4)).toBe(false);
    expect(isSprintMissing("project", null)).toBe(false);
    expect(isSprintMissing(null, null)).toBe(false);
  });
});

describe("missingInfoFlags (T-172)", () => {
  it("eksiksiz ürün hiçbir türde eksik değildir", () => {
    const result = flags({});
    expect(hasMissingInfo(result)).toBe(false);
    expect(MISSING_INFO_KINDS.every((kind) => !result[kind])).toBe(true);
  });

  it("ekip, sprint, dönem ve olgunluk boşken atanabilir eksiktir", () => {
    expect(flags({ team_id: null })).toMatchObject({ team: true });
    expect(flags({ source: "sprint_case", sprint_id: null })).toMatchObject({ sprint: true });
    expect(flags({ source: null, sprint_id: null })).toMatchObject({ sprint: false });
    expect(flags({ period_id: null })).toMatchObject({ period: true });
    expect(flags({ maturity: null })).toMatchObject({ maturity: true });
    expect(hasAssignableMissingInfo(flags({ period_id: null }))).toBe(true);
  });

  it("kategori yalnız Diğer kodlarında eksiktir; boş kategori Diğer sayılmaz", () => {
    expect(flags({ category: "other_hw" }).category).toBe(true);
    expect(flags({ category: "web" }).category).toBe(false);
    expect(flags({ category: null }).category).toBe(false);
  });

  it("kapak görseli yoksa eksiktir", () => {
    expect(flags({ has_cover: false }).cover).toBe(true);
  });

  it("açıklama eşiği: tam eşik kısa değil, baştaki sondaki boşluk sayılmaz, boş açıklama kısa", () => {
    expect(flags({ description: LONG }).description).toBe(false);
    expect(flags({ description: LONG.slice(1) }).description).toBe(true);
    expect(flags({ description: `  ${LONG.slice(1)}  ` }).description).toBe(true);
    expect(flags({ description: null }).description).toBe(true);
    expect(flags({ description: "" }).description).toBe(true);
  });

  it("yalnız içerik eksiği olan ürün atanamaz", () => {
    const content = flags({ has_cover: false, category: "other_sw" });
    expect(hasMissingInfo(content)).toBe(true);
    expect(hasAssignableMissingInfo(content)).toBe(false);
  });
});

describe("countMissingInfoFlags", () => {
  it("toplam en az bir eksiği olanları, türler kendi eksiklerini sayar", () => {
    const counts = countMissingInfoFlags([
      flags({}),
      flags({ team_id: null, maturity: null }),
      flags({ has_cover: false }),
    ]);
    expect(counts).toEqual({
      total: 2,
      team: 1,
      sprint: 0,
      period: 0,
      maturity: 1,
      category: 0,
      cover: 1,
      description: 0,
    });
  });
});

describe("kapsam (T-172)", () => {
  it("varsayılan kapsam bütün durumlardır, taslak dahil", () => {
    expect(MISSING_INFO_SCOPE.statuses).toBeNull();
    for (const status of ["draft", "pending_review", "published", "unpublished", "archived"]) {
      expect(isInMissingInfoScope(status)).toBe(true);
    }
    expect(missingInfoScopeNote()).toBe("Taslaklar dahil tüm ürünler");
  });

  it("kapsam yalnız sabitle daraltılır: Yayında kapsamında taslak sayılmaz", () => {
    const published = { statuses: ["published"] } as const;
    expect(isInMissingInfoScope("published", published)).toBe(true);
    expect(isInMissingInfoScope("draft", published)).toBe(false);
    expect(missingInfoScopeNote(published)).toBe("Yalnız Yayında durumundaki ürünler");
  });
});

describe("?field= ayrıştırıcı ve adres", () => {
  it("yedi türü kabul eder, büyük harf ve boşluğu düzeltir", () => {
    for (const kind of MISSING_INFO_KINDS) expect(parseMissingInfoField(kind)).toBe(kind);
    expect(parseMissingInfoField(" COVER ")).toBe("cover");
    expect(parseMissingInfoField(["description", "team"])).toBe("description");
  });

  it("geçersiz ya da boş değer Tümü'dür (null)", () => {
    expect(parseMissingInfoField("kapak")).toBeNull();
    expect(parseMissingInfoField("")).toBeNull();
    expect(parseMissingInfoField(undefined)).toBeNull();
    expect(parseMissingInfoField(3)).toBeNull();
  });

  it("adres tür ve aramayı taşır", () => {
    expect(missingInfoHref()).toBe("/review/missing-info");
    expect(missingInfoHref({ field: "cover" })).toBe("/review/missing-info?field=cover");
    expect(missingInfoHref({ field: "team", q: "ışık" })).toBe(
      "/review/missing-info?field=team&q=%C4%B1%C5%9F%C4%B1k",
    );
  });
});
