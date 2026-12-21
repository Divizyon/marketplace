// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "./__fixtures__/db";

const {
  db,
  isProgramTeam,
  get_collection,
  count_rule_matches,
  remove_cover_file,
  revalidateTag,
  updateTag,
} = vi.hoisted(() => ({
  db: { current: null as unknown },
  isProgramTeam: vi.fn(),
  get_collection: vi.fn(),
  count_rule_matches: vi.fn(),
  remove_cover_file: vi.fn(),
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag, updateTag }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  },
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));
vi.mock("@/lib/auth/permissions", () => ({ isProgramTeam, PROGRAM_TEAM_REQUIRED: "Yetki yok." }));
vi.mock("./queries", () => ({ get_collection, count_rule_matches }));
vi.mock("./cover-upload", () => ({ remove_cover_file }));

import {
  close_collection,
  delete_collection,
  feature_collection,
  publish_collection,
  unfeature_collection,
  update_collection_schedule,
} from "./status-actions";
import {
  COLLECTION_FEATURED_CHANGED,
  COLLECTION_INVALID_FORM,
  COLLECTION_NO_ACCESS,
  COLLECTION_NO_PRODUCTS,
  COLLECTION_NO_RULE_MATCH,
  COLLECTION_NOT_LIVE,
  COLLECTION_STALE_ERROR,
  COLLECTION_STATUS_FAILED,
} from "./types";

const ID = "00000000-0000-4000-8000-0000000000aa";
const OTHER = "00000000-0000-4000-8000-0000000000bb";
const V1 = "2026-12-15T09:05:00.654321+00:00";
const V2 = "2026-12-15T09:06:00.123456+00:00";
const NO_DATES = { starts_on: "", ends_on: "" };
const STALE = { ok: false, stale: true, error: COLLECTION_STALE_ERROR };
const SAVED = { data: [{ updated_at: V2 }] };

const fake = fake_db();
const updates = () => fake.calls_to("collections.update");
const stored = (extra: Record<string, unknown> = {}) => ({
  ok: true,
  data: {
    id: ID,
    status: "published",
    starts_on: null,
    ends_on: null,
    is_featured: false,
    updated_at: V1,
    ...extra,
  },
});

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-15T12:00:00Z"), toFake: ["Date"] });
  fake.reset();
  db.current = fake.client;
  vi.spyOn(console, "error").mockImplementation(() => {});
  isProgramTeam.mockReset().mockResolvedValue(true);
  get_collection.mockReset().mockResolvedValue(stored());
  count_rule_matches.mockReset();
  remove_cover_file.mockReset();
  revalidateTag.mockReset();
  updateTag.mockReset();
});
afterEach(() => vi.useRealTimers());

const ACTIONS = [
  ["publish", (id: string, v: string) => publish_collection(id, v, NO_DATES)],
  ["schedule", (id: string, v: string) => update_collection_schedule(id, v, NO_DATES)],
  ["close", close_collection],
  ["feature", feature_collection],
  ["unfeature", unfeature_collection],
  ["delete", delete_collection],
] as const;

describe.each(ACTIONS)("%s", (_name, action) => {
  it("yetkisiz kullanıcı ve bozuk kimlik ya da sürüm yazamaz", async () => {
    isProgramTeam.mockResolvedValueOnce(false);
    expect(await action(ID, V1)).toEqual({ ok: false, error: "Yetki yok." });
    expect(await action("x", V1)).toEqual({ ok: false, error: COLLECTION_INVALID_FORM });
    expect(await action(ID, "dün")).toEqual({ ok: false, error: COLLECTION_INVALID_FORM });
    expect(fake.calls).toHaveLength(0);
  });

  it("satır dönmezse kayıt değişmiştir", async () => {
    expect(await action(ID, V1)).toEqual(STALE);
  });
});

describe("yayımlama (AC-8.1.4-01, -03)", () => {
  it("taslak ya da kapalıdan, ekranın sürümüne koşullu yayımlar", async () => {
    fake.reply("collections.update", SAVED);
    const dates = { starts_on: "2026-12-20", ends_on: "2026-12-31" };
    expect(await publish_collection(ID, V1, dates)).toEqual({ ok: true, updated_at: V2 });
    expect(updates()).toMatchObject([
      {
        payload: { status: "published", ...dates },
        filters: [
          ["eq", "id", ID],
          ["eq", "updated_at", V1],
          ["in", "status", ["draft", "closed"]],
        ],
      },
    ]);
    expect(updateTag).toHaveBeenCalledWith("showcase:collections");
    expect(updateTag).toHaveBeenCalledWith(`showcase:collection-id:${ID}`);
  });

  it("geçersiz tarihte yazmaz, alan hatası döner", async () => {
    const result = await publish_collection(ID, V1, { starts_on: "", ends_on: "2026-12-14" });
    expect(result).toEqual({
      ok: false,
      field_errors: { ends_on: "Bitiş tarihi bugünden önce olamaz." },
    });
    expect(await publish_collection(ID, V1, null as never)).toEqual({
      ok: false,
      error: COLLECTION_INVALID_FORM,
    });
    expect(fake.calls).toHaveLength(0);
  });

  it("akıllı koleksiyon kurala uyan ürün yoksa yayımlanmaz (AC-8.1.2-02)", async () => {
    get_collection.mockResolvedValue(stored({ kind: "smart", status: "draft" }));
    fake.reply("collections.update", SAVED);
    count_rule_matches.mockResolvedValueOnce({ ok: true, data: 0 });
    expect(await publish_collection(ID, V1, NO_DATES)).toEqual({
      ok: false,
      error: COLLECTION_NO_RULE_MATCH,
    });
    count_rule_matches.mockResolvedValueOnce({ ok: false, error: "okunamadı" });
    expect(await publish_collection(ID, V1, NO_DATES)).toEqual({ ok: false, error: "okunamadı" });
    expect(updates()).toHaveLength(0);

    count_rule_matches.mockResolvedValueOnce({ ok: true, data: 1 });
    expect(await publish_collection(ID, V1, NO_DATES)).toEqual({ ok: true, updated_at: V2 });
  });

  it("diğer türlerde kural aranmaz", async () => {
    get_collection.mockResolvedValue(stored({ kind: "theme", status: "draft" }));
    fake.reply("collections.update", SAVED);
    expect(await publish_collection(ID, V1, NO_DATES)).toEqual({ ok: true, updated_at: V2 });
    expect(count_rule_matches).not.toHaveBeenCalled();
  });

  it.each([
    ["23514", COLLECTION_NO_PRODUCTS],
    ["42501", COLLECTION_NO_ACCESS],
    ["XX000", COLLECTION_STATUS_FAILED],
  ])("veritabanı hatası %s kullanıcı metnine çevrilir", async (code, error) => {
    fake.reply("collections.update", { error: { code, message: "iç ayrıntı" } });
    expect(await publish_collection(ID, V1, NO_DATES)).toEqual({ ok: false, error });
  });
});

describe("tarih ve kapatma", () => {
  it("yalnız yayındaki koleksiyonda; ileri tarihe alınınca öne çıkan kalkar", async () => {
    fake.reply("collections.update", SAVED);
    await update_collection_schedule(ID, V1, { starts_on: "", ends_on: "2026-12-31" });
    await update_collection_schedule(ID, V1, { starts_on: "2026-12-16", ends_on: "" });
    expect(updates().map((call) => call.payload)).toEqual([
      { starts_on: null, ends_on: "2026-12-31" },
      { starts_on: "2026-12-16", ends_on: null, is_featured: false },
    ]);
    expect(updates()[0].filters).toContainEqual(["in", "status", ["published"]]);
  });

  it("yalnız yayındaki kapatılır", async () => {
    fake.reply("collections.update", SAVED);
    expect(await close_collection(ID, V1)).toEqual({ ok: true, updated_at: V2 });
    expect(updates()[0]).toMatchObject({ payload: { status: "closed" } });
    expect(updates()[0].filters).toContainEqual(["in", "status", ["published"]]);
  });
});

describe("öne çıkarma (AC-8.1.4-02)", () => {
  it("önce öncekinin işaretini kaldırır, sonra yenisini işaretler", async () => {
    fake.reply("collections.update", { data: [{ id: OTHER }] }, SAVED);
    expect(await feature_collection(ID, V1)).toEqual({ ok: true, updated_at: V2 });
    expect(updates()).toMatchObject([
      { payload: { is_featured: false }, filters: [["eq", "is_featured", true]] },
      { payload: { is_featured: true } },
    ]);
    expect(updates()[1].filters).toContainEqual(["eq", "updated_at", V1]);
    expect(updateTag).toHaveBeenCalledWith("showcase:collections");
    expect(updateTag).toHaveBeenCalledWith(`showcase:collection-id:${ID}`);
    expect(updateTag).toHaveBeenCalledWith(`showcase:collection-id:${OTHER}`);
  });

  it("ekrandaki sürüm eskiyse öncekinin işaretine dokunmaz", async () => {
    get_collection.mockResolvedValue(stored({ updated_at: V2 }));
    expect(await feature_collection(ID, V1)).toEqual(STALE);
    expect(updates()).toHaveLength(0);
  });

  it.each([
    { status: "draft" },
    { status: "closed" },
    { starts_on: "2026-12-16" },
    { ends_on: "2026-12-14" },
  ])("ziyaretçiye açık değilse öne çıkmaz: %o", async (extra) => {
    get_collection.mockResolvedValue(stored(extra));
    expect(await feature_collection(ID, V1)).toEqual({ ok: false, error: COLLECTION_NOT_LIVE });
    expect(updates()).toHaveLength(0);
  });

  it("ikinci yazma başarısızsa öncekinin işaretini geri koyar", async () => {
    fake.reply("collections.update", { data: [{ id: OTHER }] }, { data: [] });
    expect(await feature_collection(ID, V1)).toEqual(STALE);
    expect(updates()[2]).toMatchObject({
      payload: { is_featured: true },
      filters: [
        ["eq", "id", OTHER],
        ["eq", "status", "published"],
      ],
    });
  });

  it("aynı anda başkası işaretlediyse onun seçimi kalır", async () => {
    fake.reply("collections.update", { data: [] }, { error: { code: "23505" } });
    expect(await feature_collection(ID, V1)).toEqual({
      ok: false,
      error: COLLECTION_FEATURED_CHANGED,
    });
    expect(updates()).toHaveLength(2);
  });

  it("zaten öne çıkansa yazmaz", async () => {
    get_collection.mockResolvedValue(stored({ is_featured: true }));
    expect(await feature_collection(ID, V1)).toEqual({ ok: true, updated_at: V1 });
    expect(updates()).toHaveLength(0);
  });
});

describe("silme (AC-8.1.4-03)", () => {
  it("yalnız hiç yayımlanmamış taslağı siler ve listeye döner", async () => {
    fake.reply("collections.delete", { data: [{ id: ID }] });
    await expect(delete_collection(ID, V1)).rejects.toThrow("NEXT_REDIRECT:/review/collections");
    expect(fake.calls_to("collections.delete")[0].filters).toEqual([
      ["eq", "id", ID],
      ["eq", "updated_at", V1],
      ["eq", "status", "draft"],
      ["is", "first_published_at", null],
    ]);
    expect(remove_cover_file).not.toHaveBeenCalled();
    expect(updateTag).toHaveBeenCalledWith("showcase:collections");
    expect(updateTag).toHaveBeenCalledWith(`showcase:collection-id:${ID}`);
  });

  it("kapağı varsa dosyasını koleksiyondan sonra siler", async () => {
    fake.reply("collections.delete", { data: [{ id: ID, cover_path: `${ID}/k.jpg` }] });
    await expect(delete_collection(ID, V1)).rejects.toThrow("NEXT_REDIRECT");
    expect(remove_cover_file).toHaveBeenCalledWith(fake.client, `${ID}/k.jpg`);
    expect(updateTag).toHaveBeenCalledWith("showcase:collections");
    expect(updateTag).toHaveBeenCalledWith(`showcase:collection-id:${ID}`);
  });

  it("silinemezse kapak dosyasına dokunmaz", async () => {
    fake.reply("collections.delete", { data: [] });
    expect(await delete_collection(ID, V1)).toEqual(STALE);
    expect(remove_cover_file).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });
});
