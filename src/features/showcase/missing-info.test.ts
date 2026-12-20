import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/auth/permissions", () => ({ canViewProgramPanel: vi.fn() }));
vi.mock("@/shared/units/server", () => ({ listUnitCategories: vi.fn() }));

const { SHORT_DESCRIPTION_MAX_LENGTH, computeMissingInfo, loadMissingInfo } =
  await import("./missing-info");
const { canViewProgramPanel } = await import("@/lib/auth/permissions");
const { createClient } = await import("@/lib/supabase/server");

const long = "a".repeat(SHORT_DESCRIPTION_MAX_LENGTH);
const row = (over: Partial<Parameters<typeof computeMissingInfo>[0][number]> & { id: string }) => ({
  slug: over.id,
  name: over.id.toUpperCase(),
  category: "web",
  maturity: "demo",
  description: long,
  ...over,
});

describe("computeMissingInfo (K3)", () => {
  const rows = computeMissingInfo(
    [
      row({ id: "a" }),
      row({ id: "b", maturity: null, category: "other" }),
      row({ id: "c", description: long.slice(1) }),
      row({ id: "d", description: null }),
      row({ id: "e", description: `  ${long.slice(1)}  ` }),
    ],
    new Set(["a", "b", "c"]),
    new Set(["other"]),
  );
  const names = (key: string) => rows.find((r) => r.key === key)?.products.map((p) => p.slug);

  it("dört satırı sabit sırada döndürür", () => {
    expect(rows.map((r) => r.key)).toEqual([
      "no_maturity",
      "other_category",
      "no_cover",
      "short_description",
    ]);
  });

  it("olgunluğu boş, Diğer kategorisindeki, kapaksız ve kısa açıklamalı ürünleri ayırır", () => {
    expect(names("no_maturity")).toEqual(["b"]);
    expect(names("other_category")).toEqual(["b"]);
    expect(names("no_cover")).toEqual(["d", "e"]);
  });

  it("açıklama eşiği: tam eşik kısa değil, baştaki sondaki boşluk sayılmaz, boş açıklama kısa", () => {
    expect(names("short_description")).toEqual(["c", "d", "e"]);
  });

  it("boş veride dört satır da sıfırdır", () => {
    expect(computeMissingInfo([], new Set(), new Set()).map((r) => r.products.length)).toEqual([
      0, 0, 0, 0,
    ]);
  });
});

describe("loadMissingInfo yetkisi", () => {
  it("Program Ekibi değilse veri okunmadan null döner", async () => {
    vi.mocked(canViewProgramPanel).mockResolvedValue(false);
    expect(await loadMissingInfo()).toBeNull();
    expect(createClient).not.toHaveBeenCalled();
  });
});
