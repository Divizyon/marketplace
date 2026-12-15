// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "./__fixtures__/db";

const { db, requireProgramTeam, listPeriods, listStartedSprints } = vi.hoisted(() => ({
  db: { current: null as unknown },
  requireProgramTeam: vi.fn(),
  listPeriods: vi.fn(),
  listStartedSprints: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));
vi.mock("@/shared/periods/queries", () => ({ listPeriods }));
vi.mock("@/shared/sprints/queries", () => ({ listStartedSprints }));
vi.mock("@/shared/product-images/signed-urls", () => ({
  signStorageKeys: async (_: unknown, keys: string[]) =>
    new Map(keys.map((key) => [key, `https://storage.example/${key}`])),
}));

import {
  get_collection,
  list_candidates,
  list_collection_items,
  list_collections,
  list_source_options,
} from "./queries";
import { COLLECTION_LOAD_FAILED, COLLECTION_NO_ACCESS } from "./types";

const ID = "00000000-0000-4000-8000-0000000000aa";
const NEW_PERIOD = "00000000-0000-4000-8000-0000000000b1";
const OLD_PERIOD = "00000000-0000-4000-8000-0000000000b2";
const THEME = { id: ID, kind: "theme", sprint_id: null, period_id: null } as const;

function product(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    name: `Ürün ${id}`,
    team_name: null,
    maturity: "beta",
    status: "published",
    published_at: null,
    period_id: null,
    ...extra,
  };
}

const fake = fake_db();
beforeEach(() => {
  fake.reset();
  db.current = fake.client;
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireProgramTeam.mockReset().mockResolvedValue(undefined);
  listPeriods.mockReset().mockResolvedValue({
    ok: true,
    data: [
      { id: NEW_PERIOD, name: "2026 Güz", starts_on: "2026-09-01", is_current: true },
      { id: OLD_PERIOD, name: "2026 Bahar", starts_on: "2026-02-01", is_current: false },
    ],
  });
  listStartedSprints
    .mockReset()
    .mockResolvedValue({ ok: true, data: [{ id: 4, label: "Sprint 4" }] });
});

describe("yetki (AC-8.1.1-01)", () => {
  it.each([
    ["list_collections", () => list_collections()],
    ["get_collection", () => get_collection(ID)],
    ["list_collection_items", () => list_collection_items(THEME)],
    ["list_candidates", () => list_candidates("")],
    ["list_source_options", () => list_source_options()],
  ])("%s: yetkisizse veri okunmaz", async (_name, read) => {
    requireProgramTeam.mockRejectedValue(new Error("yetki yok"));
    await expect(read()).rejects.toThrow("yetki yok");
    expect(fake.calls).toHaveLength(0);
  });
});

describe("koleksiyon okuma", () => {
  it("biçimsiz kimlikte sorgu yapmaz, olmayan kayıtta null döner", async () => {
    expect(await get_collection("yok")).toEqual({ ok: true, data: null });
    expect(fake.calls).toHaveLength(0);
    expect(await get_collection(ID)).toEqual({ ok: true, data: null });
  });

  it("bilinmeyen türdeki satır listede gösterilmez", async () => {
    const row = { id: ID, title: "A", kind: "theme", status: "draft", updated_at: "x" };
    fake.reply("collections.select", { data: [row, { ...row, id: "2", kind: "yeni" }] });
    expect(await list_collections()).toEqual({ ok: true, data: [row] });
  });

  it("veritabanı hatasını kullanıcı mesajına çevirir", async () => {
    fake.reply("collections.select", { error: { code: "42501" } });
    expect(await list_collections()).toEqual({ ok: false, error: COLLECTION_NO_ACCESS });
    fake.reply("collections.select", { error: { code: "XX000" } });
    expect(await list_collections()).toEqual({ ok: false, error: COLLECTION_LOAD_FAILED });
  });
});

describe("list_collection_items (AC-8.1.1-02, -03)", () => {
  it("Tema: elle verilen sırayla; yayından kalkan düşer ve sayılır, arşivlenen rozetle kalır", async () => {
    fake.reply("collection_products.select", {
      data: ["c", "a", "b"].map((product_id, i) => ({ product_id, position: (i + 1) * 1024 })),
    });
    fake.reply("public_products.select", {
      data: [product("a", { status: "archived" }), product("c")],
    });
    fake.reply("public_product_images.select", {
      data: [{ product_id: "c", storage_key: "c.webp" }],
    });
    const result = await list_collection_items(THEME);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.items.map((p) => [p.id, p.archived, p.cover_url])).toEqual([
      ["c", false, "https://storage.example/c.webp"],
      ["a", true, null],
    ]);
    expect(result.data.hidden_count).toBe(1);
  });

  it("Sprint: ürünler sprintten okunur; en yeni dönem önce gelir", async () => {
    fake.reply("public_products.select", {
      data: [
        product("a", { period_id: OLD_PERIOD }),
        product("b"),
        product("c", { period_id: NEW_PERIOD }),
      ],
    });
    const result = await list_collection_items({ ...THEME, kind: "sprint", sprint_id: 4 });
    if (!result.ok) throw new Error(result.error);
    expect(result.data.items.map((p) => p.id)).toEqual(["c", "a", "b"]);
    expect(fake.calls_to("public_products.select")[0].filters).toContainEqual([
      "eq",
      "sprint_id",
      4,
    ]);
    // Satırlar yalnız küratör notu için okunur; üyelik ve sıra onlardan gelmez.
    expect(fake.calls_to("collection_products.select").map((call) => call.payload)).toEqual([
      "product_id, curator_note",
    ]);
  });

  it("Dönem: ürünler dönemden okunur", async () => {
    fake.reply("public_products.select", { data: [product("a")] });
    const result = await list_collection_items({ ...THEME, kind: "period", period_id: NEW_PERIOD });
    expect(result).toMatchObject({ ok: true, data: { items: [{ id: "a" }], hidden_count: 0 } });
    expect(fake.calls[0].filters).toContainEqual(["eq", "period_id", NEW_PERIOD]);
  });

  it("Akıllı: kural T-126'ya kadar yok, sorgu yapılmaz", async () => {
    expect(await list_collection_items({ ...THEME, kind: "smart" })).toEqual({
      ok: true,
      data: { items: [], hidden_count: 0 },
    });
    expect(fake.calls).toHaveLength(0);
  });

  it("kapaklar okunamazsa liste yine açılır", async () => {
    fake.reply("collection_products.select", { data: [{ product_id: "a", position: 1 }] });
    fake.reply("public_products.select", { data: [product("a")] });
    fake.reply("public_product_images.select", { error: { code: "XX000" } });
    expect(await list_collection_items(THEME)).toMatchObject({
      ok: true,
      data: { items: [{ id: "a", cover_url: null }] },
    });
  });
});

describe("seçenekler", () => {
  it("ürün araması sunucuda list_public_products ile yapılır", async () => {
    fake.reply("rpc.list_public_products", { data: [{ id: "a" }] });
    fake.reply("public_products.select", { data: [product("a")] });
    expect(await list_candidates("ıstanbul")).toMatchObject({ ok: true, data: [{ id: "a" }] });
    expect(fake.calls[0].payload).toMatchObject({ p_query: "ıstanbul", p_sort: "name" });
  });

  it("sprint ve dönemler form seçeneğine çevrilir; hata aktarılır", async () => {
    expect(await list_source_options()).toEqual({
      ok: true,
      data: {
        sprints: [{ value: "4", label: "Sprint 4" }],
        periods: [
          { value: NEW_PERIOD, label: "2026 Güz" },
          { value: OLD_PERIOD, label: "2026 Bahar" },
        ],
      },
    });
    listPeriods.mockResolvedValue({ ok: false, error: "Dönemler okunamadı." });
    expect(await list_source_options()).toEqual({ ok: false, error: "Dönemler okunamadı." });
  });
});

describe("küratör notu (AC-8.1.3-03)", () => {
  const SPRINT = { id: ID, kind: "sprint", sprint_id: 4, period_id: null } as const;

  it("yalnız bu koleksiyonun notunu ürüne ekler", async () => {
    fake.reply("public_products.select", { data: [product("a"), product("b")] });
    fake.reply("collection_products.select", {
      data: [{ product_id: "a", curator_note: "Neden burada?" }],
    });
    const result = await list_collection_items(SPRINT);
    expect(result.ok && result.data.items.map((item) => item.curator_note)).toEqual([
      "Neden burada?",
      null,
    ]);
    expect(fake.calls_to("collection_products.select")[0].filters).toEqual([
      ["eq", "collection_id", ID],
    ]);
  });

  it("not okunamazsa boş not göstermek yerine hata döner", async () => {
    fake.reply("public_products.select", { data: [product("a")] });
    fake.reply("collection_products.select", { error: { code: "XX000" } });
    expect(await list_collection_items(SPRINT)).toEqual({
      ok: false,
      error: COLLECTION_LOAD_FAILED,
    });
  });
});
