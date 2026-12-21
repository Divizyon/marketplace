// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "./__fixtures__/db";

const { db, requireProgramTeam } = vi.hoisted(() => ({
  db: { current: null as unknown },
  requireProgramTeam: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));
vi.mock("@/shared/periods/queries", () => ({
  listPeriods: async () => ({ ok: true, data: [] }),
}));

import { list_collections } from "./list-queries";
import { COLLECTION_LOAD_FAILED, COLLECTION_NO_ACCESS } from "./types";

const ALL = { statuses: [], kinds: [] };
const row = (id: string, kind: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: id,
  kind,
  status: "draft",
  sprint_id: null,
  period_id: null,
  starts_on: null,
  ends_on: null,
  is_featured: false,
  updated_at: "2026-12-10T09:00:00+00:00",
  ...extra,
});

const fake = fake_db();
beforeEach(() => {
  fake.reset();
  db.current = fake.client;
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireProgramTeam.mockReset().mockResolvedValue(undefined);
});

async function items(filter: Parameters<typeof list_collections>[0] = ALL) {
  const result = await list_collections(filter);
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

describe("list_collections · arama (CU-z8r3fee69f)", () => {
  it("q yokken süzgeç yok; q başlığa Türkçe uyumlu imatch olarak gider", async () => {
    await items();
    await items({ statuses: [], kinds: [], q: "ıstanbul" });
    const [plain, searched] = fake.calls_to("collections.select");
    expect(plain.filters.some(([op]) => op === "or")).toBe(false);
    expect(searched.filters).toContainEqual(["or", 'title.imatch."[iIıİ]stanbul"']);
  });
});

describe("list_collections (AC-8.1.4-04)", () => {
  it("yetkisizse veri okunmaz", async () => {
    requireProgramTeam.mockRejectedValue(new Error("yetki yok"));
    await expect(list_collections(ALL)).rejects.toThrow("yetki yok");
    expect(fake.calls).toHaveLength(0);
  });

  it("durum ve tür filtresini sorguya yazar; boş filtre sınırlamaz", async () => {
    await items({ statuses: ["draft"], kinds: ["theme", "smart"] });
    await items();
    const [filtered, all] = fake.calls_to("collections.select");
    expect(filtered.filters).toEqual([
      ["in", "status", ["draft"]],
      ["in", "kind", ["theme", "smart"]],
      ["order", "id"],
    ]);
    expect(all.filters).toEqual([["order", "id"]]);
  });

  it("türüne göre vitrinde görünen ürünleri sayar; kuralı olmayan akıllı koleksiyon boştur", async () => {
    fake.reply("collections.select", {
      data: [
        row("t", "theme"),
        row("s", "sprint", { sprint_id: 4 }),
        row("p", "period", { period_id: "p1" }),
        row("a", "smart"),
      ],
    });
    fake.reply("public_products.select", {
      data: [
        { id: "1", sprint_id: 4, period_id: "p1" },
        { id: "2", sprint_id: 4, period_id: null },
      ],
    });
    fake.reply("collection_products.select", {
      data: [
        { collection_id: "t", product_id: "1" },
        { collection_id: "t", product_id: "yayından kalkmış" },
        { collection_id: "a", product_id: "2" },
      ],
    });
    const counts = (await items()).map((item) => [item.id, item.product_count]);
    expect(Object.fromEntries(counts)).toEqual({ t: 1, s: 2, p: 1, a: 0 });
  });

  it("akıllı koleksiyonda sabitleri ve işaretsiz eşleşmeleri sayar; okunamazsa sayı yoktur", async () => {
    fake.reply("collections.select", { data: [row("a", "smart")] });
    fake.reply("collection_rules.select", {
      data: [
        {
          category: "saglik",
          technology: null,
          platform: null,
          maturity: null,
          source: null,
          sprint_id: null,
          period_id: null,
          sort_by: "name",
        },
      ],
    });
    const mark = { is_pinned: false, is_excluded: false, position: null };
    fake.reply("collection_products.select", {
      data: [
        { ...mark, product_id: "sabit", is_pinned: true, position: 1 },
        { ...mark, product_id: "haric", is_excluded: true },
      ],
    });
    // Sırayla: sayaç, kurala uyanlar, görünen sabitler.
    fake.reply(
      "public_products.select",
      { data: [] },
      { data: [{ id: "sabit" }, { id: "haric" }, { id: "x" }, { id: "y" }] },
      { data: [{ id: "sabit" }] },
    );
    expect(await items()).toMatchObject([{ product_count: 3, rule_match_count: 3 }]);

    fake.reply("collection_rules.select", { error: { code: "500" } });
    expect(await items()).toMatchObject([{ product_count: null, rule_match_count: null }]);
  });

  it("görüntülenmeyi bütün günler ve kanallardan, 1000 satırı aşsa da toplar", async () => {
    fake.reply("collections.select", { data: [row("t", "theme"), row("u", "theme")] });
    fake.reply(
      "collection_daily_stats.select",
      { data: Array.from({ length: 1000 }, () => ({ collection_id: "t", views: 1 })) },
      { data: [{ collection_id: "t", views: 5 }] },
    );
    const views = (await items()).map((item) => item.view_count);
    expect(views).toEqual([1005, 0]);
    expect(fake.calls_to("collection_daily_stats.select").map((c) => c.filters.at(-1))).toEqual([
      ["range", 0, 999],
      ["range", 1000, 1999],
    ]);
  });

  it("ürün işlemi son güncellenmeyi ilerletir ve sırayı belirler", async () => {
    fake.reply("collections.select", { data: [row("a", "theme"), row("b", "theme")] });
    fake.reply(
      "collection_activity_log.select",
      { data: [] },
      { data: [{ created_at: "2026-12-12T09:00:00+00:00" }] },
    );
    expect((await items()).map((item) => [item.id, item.last_activity_at])).toEqual([
      ["b", "2026-12-12T09:00:00+00:00"],
      ["a", "2026-12-10T09:00:00+00:00"],
    ]);
  });

  it("sayılar okunamazsa liste yine açılır", async () => {
    fake.reply("collections.select", { data: [row("t", "theme")] });
    const error = { error: { code: "500", message: "x" } };
    fake.reply("public_products.select", error);
    fake.reply("collection_daily_stats.select", error);
    expect(await items()).toMatchObject([{ id: "t", product_count: null, view_count: null }]);
  });

  it("bilinmeyen türdeki satır gösterilmez", async () => {
    fake.reply("collections.select", { data: [row("t", "theme"), row("x", "yeni")] });
    expect((await items()).map((item) => item.id)).toEqual(["t"]);
  });

  it("yetki ve okuma hatası ayrı mesaj verir", async () => {
    fake.reply("collections.select", { error: { code: "42501" } }, { error: { code: "500" } });
    expect(await list_collections(ALL)).toEqual({ ok: false, error: COLLECTION_NO_ACCESS });
    expect(await list_collections(ALL)).toEqual({ ok: false, error: COLLECTION_LOAD_FAILED });
  });
});
