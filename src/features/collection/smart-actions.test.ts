// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "./__fixtures__/db";

const { db, isProgramTeam, queries, read_rule_preview, revalidateTag, updateTag } = vi.hoisted(
  () => ({
    db: { current: null as unknown },
    isProgramTeam: vi.fn(),
    revalidateTag: vi.fn(),
    updateTag: vi.fn(),
    queries: {
      get_collection: vi.fn(),
      list_collection_marks: vi.fn(),
      list_smart_contents: vi.fn(),
    },
    read_rule_preview: vi.fn(),
  }),
);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag, updateTag }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));
vi.mock("@/lib/auth/permissions", () => ({ isProgramTeam, PROGRAM_TEAM_REQUIRED: "Yetki yok." }));
vi.mock("./queries", () => queries);
vi.mock("./smart-queries", () => ({ read_rule_preview }));

import {
  exclude_product,
  include_product,
  pin_product,
  preview_rule,
  save_rule,
  unpin_product,
} from "./smart-actions";
import {
  EMPTY_RULE,
  NOT_SMART_ERROR,
  PIN_LIMIT_ERROR,
  PRODUCT_NOT_VISIBLE,
  RULE_EMPTY_ERROR,
  RULE_INVALID_ERROR,
  RULE_STALE_ERROR,
} from "./smart-rules";
import { COLLECTION_INVALID_FORM, COLLECTION_PRODUCTS_CHANGED } from "./types";

const ID = "00000000-0000-4000-8000-0000000000aa";
const [P1, P2, P3, P4] = ["1", "2", "3", "4"].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
const CONTENTS = { items: [], pinned_ids: [], hidden_pin_ids: [], excluded: [], match_count: 0 };
const WEB = { ...EMPTY_RULE, category: "web" };
const pin = (product_id: string, position: number) => ({
  product_id,
  position,
  is_pinned: true,
  is_excluded: false,
});
const excluded = { product_id: P1, position: null, is_pinned: false, is_excluded: true };
const marks = (...data: unknown[]) =>
  queries.list_collection_marks.mockResolvedValue({ ok: true, data });

const fake = fake_db();
beforeEach(() => {
  vi.clearAllMocks();
  fake.reset();
  db.current = fake.client;
  vi.spyOn(console, "error").mockImplementation(() => {});
  isProgramTeam.mockResolvedValue(true);
  queries.get_collection.mockResolvedValue({ ok: true, data: { id: ID, kind: "smart" } });
  queries.list_smart_contents.mockResolvedValue({ ok: true, data: CONTENTS });
  marks();
  fake.reply("public_products.select", { data: [{ id: P1 }] });
  fake.reply("collection_products.insert", { data: [{ product_id: P1 }] });
  fake.reply("collection_products.update", { data: [{ product_id: P1 }] });
});

describe("yetki ve hedef", () => {
  it.each([
    ["save_rule", () => save_rule(ID, WEB, null)],
    ["pin_product", () => pin_product(ID, P1)],
    ["unpin_product", () => unpin_product(ID, P1)],
    ["exclude_product", () => exclude_product(ID, P1)],
    ["include_product", () => include_product(ID, P1)],
    ["preview_rule", () => preview_rule(WEB)],
  ])("%s: yetkisizse hiçbir şey okumaz ve yazmaz", async (_name, run) => {
    isProgramTeam.mockResolvedValue(false);
    expect(await run()).toEqual({ ok: false, error: "Yetki yok." });
    expect(fake.calls).toHaveLength(0);
    expect(read_rule_preview).not.toHaveBeenCalled();
  });

  it("akıllı olmayan koleksiyonu ve biçimsiz kimliği reddeder", async () => {
    expect(await pin_product("x", P1)).toMatchObject({ error: COLLECTION_INVALID_FORM });
    expect(await pin_product(ID, "x")).toMatchObject({ error: COLLECTION_INVALID_FORM });
    queries.get_collection.mockResolvedValue({ ok: true, data: { id: ID, kind: "theme" } });
    expect(await save_rule(ID, WEB, null)).toMatchObject({ error: NOT_SMART_ERROR });
    expect(fake.calls).toHaveLength(0);
  });
});

describe("kural", () => {
  it("önizleme geçersiz kuralda sorgu yapmaz", async () => {
    expect(await preview_rule(EMPTY_RULE)).toEqual({ ok: false, error: RULE_EMPTY_ERROR });
    expect(read_rule_preview).not.toHaveBeenCalled();
    read_rule_preview.mockResolvedValue({ ok: true, data: { total: 1, items: [] } });
    expect(await preview_rule(WEB)).toMatchObject({ ok: true, data: { total: 1 } });
  });

  it("ilk kaydı ekler; aynı anda eklenmişse üstüne yazmaz", async () => {
    expect(await save_rule(ID, WEB, null)).toEqual({ ok: true, contents: CONTENTS });
    expect(updateTag).toHaveBeenCalledWith("showcase:collections");
    expect(updateTag).toHaveBeenCalledWith(`showcase:collection-id:${ID}`);
    expect(fake.calls[0]).toMatchObject({
      target: "collection_rules.insert",
      payload: { collection_id: ID, category: "web", platform: null, sort_by: "newest" },
    });
    fake.reply("collection_rules.insert", { error: { code: "23505" } });
    expect(await save_rule(ID, WEB, null)).toEqual({
      ok: false,
      stale: true,
      error: RULE_STALE_ERROR,
    });
  });

  it("güncelleme ekranın bildiği eski kurala koşulludur", async () => {
    fake.reply("collection_rules.update", { data: [{ collection_id: ID }] });
    expect(await save_rule(ID, { ...WEB, sprint_id: "4" }, WEB)).toMatchObject({ ok: true });
    const { filters, payload } = fake.calls_to("collection_rules.update")[0];
    expect(payload).toMatchObject({ category: "web", sprint_id: 4 });
    expect(filters).toContainEqual(["eq", "collection_id", ID]);
    expect(filters).toContainEqual(["eq", "category", "web"]);
    expect(filters).toContainEqual(["eq", "sort_by", "newest"]);
    expect(filters).toContainEqual(["is", "sprint_id", null]);

    fake.reply("collection_rules.update", { data: [] });
    expect(await save_rule(ID, WEB, WEB)).toMatchObject({ stale: true, error: RULE_STALE_ERROR });
  });

  it("sözlükte olmayan değeri veritabanı reddeder", async () => {
    fake.reply("collection_rules.insert", { error: { code: "23503" } });
    expect(await save_rule(ID, WEB, null)).toEqual({ ok: false, error: RULE_INVALID_ERROR });
  });
});

describe("sabit ve hariç", () => {
  it("boş olan ilk sıraya sabitler", async () => {
    marks(pin(P2, 1), pin(P3, 3));
    expect(await pin_product(ID, P1)).toMatchObject({ ok: true });
    expect(updateTag).toHaveBeenCalledWith("showcase:collections");
    expect(updateTag).toHaveBeenCalledWith(`showcase:collection-id:${ID}`);
    expect(fake.calls_to("collection_products.insert")[0].payload).toEqual({
      collection_id: ID,
      product_id: P1,
      is_pinned: true,
      is_excluded: false,
      position: 2,
    });
  });

  it("dördüncü sabiti ve vitrinde olmayan ürünü reddeder; yinelenen istek yazmaz", async () => {
    marks(pin(P2, 1), pin(P3, 2), pin(P4, 3));
    expect(await pin_product(ID, P1)).toMatchObject({ ok: false, error: PIN_LIMIT_ERROR });
    expect(await pin_product(ID, P2)).toMatchObject({ ok: true });
    marks();
    fake.reply("public_products.select", { data: [] });
    expect(await pin_product(ID, P1)).toMatchObject({ ok: false, error: PRODUCT_NOT_VISIBLE });
    expect(fake.calls_to("collection_products.insert")).toHaveLength(0);
  });

  it("aynı anda dolan sırada güncel içerikle hata döner", async () => {
    fake.reply("collection_products.insert", { error: { code: "23505" } });
    expect(await pin_product(ID, P1)).toEqual({
      ok: false,
      error: COLLECTION_PRODUCTS_CHANGED,
      contents: CONTENTS,
    });
  });

  it("var olan satırı günceller: sabiti kaldırma, hariç tutma, geri alma", async () => {
    const payload = () => fake.calls_to("collection_products.update").at(-1)?.payload;
    const clear = { is_pinned: false, is_excluded: false, position: null };
    marks(pin(P1, 1));
    await unpin_product(ID, P1);
    expect(payload()).toEqual(clear);
    await exclude_product(ID, P1);
    expect(payload()).toEqual({ ...clear, is_excluded: true });
    marks(excluded);
    await include_product(ID, P1);
    expect(payload()).toEqual(clear);
    await pin_product(ID, P1);
    expect(payload()).toEqual({ is_pinned: true, is_excluded: false, position: 1 });
    expect(fake.calls_to("collection_products.insert")).toHaveLength(0);
  });
});
