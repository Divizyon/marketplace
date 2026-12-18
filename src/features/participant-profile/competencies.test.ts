import { describe, expect, it } from "vitest";
import {
  badgeText,
  buildBadges,
  parseBadgeParam,
  profileBadgeHref,
  resolveBadgeFilter,
} from "./competencies";

const USER = "00000000-0000-4000-8000-000000000001";

describe("buildBadges (T-113 · AC-7.1.3-01)", () => {
  it("önce ürün sayısı, sonra position, eşitlikte Türkçe ad sırası", () => {
    const badges = buildBadges([
      { kind: "technology", code: "vue", label: "Vue", position: 1, product_count: 1 },
      { kind: "role", code: "backend", label: "Backend", position: 3, product_count: 2 },
      { kind: "role", code: "frontend", label: "Frontend", position: 2, product_count: 2 },
      { kind: "technology", code: "s", label: "Sunucu", position: 4, product_count: 1 },
      { kind: "technology", code: "c", label: "Çizim", position: 4, product_count: 1 },
    ]);
    expect(badges.map((b) => b.code)).toEqual(["frontend", "backend", "vue", "c", "s"]);
  });

  it("eksik, tanınmayan, ürünsüz ve tekrarlanan satırları atlar", () => {
    const badges = buildBadges([
      { kind: "role", code: "frontend", label: " Frontend ", position: 1, product_count: 3 },
      { kind: "role", code: "frontend", label: "Frontend", position: 1, product_count: 3 },
      { kind: "manual", code: "x", label: "X", position: 1, product_count: 1 },
      { kind: "role", code: null, label: "Y", position: 1, product_count: 1 },
      { kind: "role", code: "z", label: "", position: 1, product_count: 1 },
      { kind: "technology", code: "go", label: "Go", position: 1, product_count: 0 },
    ]);
    expect(badges).toEqual([
      { kind: "role", code: "frontend", label: "Frontend", product_count: 3 },
    ]);
  });

  it("metin: 'Frontend ×3'", () => {
    expect(badgeText({ kind: "role", code: "frontend", label: "Frontend", product_count: 3 })).toBe(
      "Frontend ×3",
    );
  });
});

describe("rozet filtresi adresi (T-113 · AC-7.1.3-02)", () => {
  it("geçerli değeri ayrıştırır", () => {
    expect(parseBadgeParam("role:frontend")).toEqual({ kind: "role", code: "frontend" });
    expect(parseBadgeParam("technology:next.js")).toEqual({ kind: "technology", code: "next.js" });
  });

  it("bozuk, birden fazla ya da bilinmeyen türde değer filtre değildir", () => {
    for (const value of [
      undefined,
      "",
      "frontend",
      "team:x",
      "role:",
      "role:a b",
      `role:${"a".repeat(65)}`,
      ["role:a", "role:b"],
    ]) {
      expect(parseBadgeParam(value)).toBeNull();
    }
  });

  it("bağlantı profil adresine ?badge= ekler; filtresiz bağlantı düz profildir", () => {
    const href = profileBadgeHref(USER, { kind: "role", code: "frontend" });
    expect(href).toBe(`/participants/${USER}?badge=role:frontend`);
    expect(profileBadgeHref(USER, null)).toBe(`/participants/${USER}`);
    // Adresten geri okunan değer aynı filtreyi verir (paylaşılabilir bağlantı).
    const value = new URL(href, "https://example.invalid").searchParams.get("badge");
    expect(parseBadgeParam(value ?? undefined)).toEqual({ kind: "role", code: "frontend" });
  });

  it("yalnızca kişinin rozetlerinden biri filtre olur", () => {
    const badges = buildBadges([
      { kind: "role", code: "frontend", label: "Frontend", position: 1, product_count: 1 },
    ]);
    expect(resolveBadgeFilter({ kind: "role", code: "frontend" }, badges)?.label).toBe("Frontend");
    expect(resolveBadgeFilter({ kind: "technology", code: "frontend" }, badges)).toBeNull();
    expect(resolveBadgeFilter(null, badges)).toBeNull();
  });
});
