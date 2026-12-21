// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "./__fixtures__/db";

const { db, isProgramTeam, redirect, queries, revalidateTag, updateTag } = vi.hoisted(() => ({
  db: { current: null as unknown },
  isProgramTeam: vi.fn(),
  redirect: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  }),
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
  queries: {
    get_collection: vi.fn(),
    list_candidates: vi.fn(),
    list_collection_items: vi.fn(),
    list_collection_titles: vi.fn(),
    list_positions: vi.fn(),
    source_exists: vi.fn(),
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag, updateTag }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));
vi.mock("@/lib/auth/permissions", () => ({
  isProgramTeam,
  PROGRAM_TEAM_REQUIRED: "Bu sayfa yalnızca Program Ekibine açıktır.",
}));
vi.mock("./queries", () => queries);

import {
  add_collection_product,
  check_same_title,
  create_collection,
  move_collection_product,
  remove_collection_product,
  search_candidates,
  set_curator_note,
  update_collection,
} from "./actions";
import {
  COLLECTION_INVALID_FORM,
  COLLECTION_NOT_THEME,
  COLLECTION_PRODUCT_NOT_PUBLISHED,
  COLLECTION_PRODUCTS_CHANGED,
  COLLECTION_SAVE_FAILED,
  COLLECTION_STALE_ERROR,
  CURATOR_NOTE_CHANGED,
  CURATOR_NOTE_FAILED,
  CURATOR_NOTE_NOT_MEMBER,
} from "./types";

const KEY = "1a2b3c4d-0000-4000-8000-000000000000";
const ID = "00000000-0000-4000-8000-0000000000aa";
const PERIOD = "00000000-0000-4000-8000-0000000000b1";
const [P1, P2, P3] = ["1", "2", "3"].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
const VERSION = "2026-12-15T09:05:00.654321+00:00";
const VALUES = {
  title: "Sağlık",
  description: "",
  story_markdown: "",
  color_theme: "",
  area: "",
  kind: "theme",
  sprint_id: "",
  period_id: "",
};
const CONTENTS = { items: [], hidden_count: 0 };

function form(values: Partial<typeof VALUES> = {}, extra: Record<string, string> = {}) {
  const fd = new FormData();
  for (const [name, value] of Object.entries({ key: KEY, ...VALUES, ...values, ...extra })) {
    fd.set(name, value);
  }
  return fd;
}
const edit = (values: Partial<typeof VALUES> = {}) =>
  form(values, { key: ID, updated_at: VERSION });

function stored(extra: Record<string, unknown> = {}) {
  return { ok: true, data: { id: ID, kind: "theme", sprint_id: null, period_id: null, ...extra } };
}

const fake = fake_db();
beforeEach(() => {
  vi.clearAllMocks();
  fake.reset();
  db.current = fake.client;
  vi.spyOn(console, "error").mockImplementation(() => {});
  isProgramTeam.mockResolvedValue(true);
  queries.get_collection.mockResolvedValue(stored());
  queries.list_candidates.mockResolvedValue({ ok: true, data: [] });
  queries.list_collection_items.mockResolvedValue({ ok: true, data: CONTENTS });
  queries.list_collection_titles.mockResolvedValue({ ok: true, data: [] });
  queries.list_positions.mockResolvedValue({
    ok: true,
    data: [
      { product_id: P1, position: 1024 },
      { product_id: P2, position: 2048 },
    ],
  });
  queries.source_exists.mockResolvedValue({ ok: true, data: true });
});

describe("yetki (AC-8.1.1-01)", () => {
  it("Program Ekibi değilse hiçbir işlem veritabanına gitmez", async () => {
    isProgramTeam.mockResolvedValue(false);
    expect((await create_collection({}, form())).error).toContain("Program Ekibi");
    expect((await update_collection({}, edit())).error).toContain("Program Ekibi");
    expect((await add_collection_product(ID, P3)).ok).toBe(false);
    expect((await remove_collection_product(ID, P1)).ok).toBe(false);
    expect((await move_collection_product(ID, P1, null)).ok).toBe(false);
    expect((await set_curator_note(ID, P1, "Not", null)).ok).toBe(false);
    expect((await search_candidates("a")).ok).toBe(false);
    expect(await check_same_title("Sağlık", null)).toBe(false);
    expect(fake.calls).toHaveLength(0);
    expect(queries.list_candidates).not.toHaveBeenCalled();
  });
});

describe("create_collection", () => {
  it("kaydeder ve düzenleme ekranına gider; durum gönderilmez (Taslak veritabanı varsayılanı)", async () => {
    fake.reply("collections.insert", { data: { id: ID } });
    await expect(create_collection({}, form())).rejects.toThrow(
      `NEXT_REDIRECT:/review/collections/${ID}`,
    );
    expect(fake.calls[0].payload).toEqual({
      title: "Sağlık",
      description: null,
      story_markdown: null,
      color_theme: null,
      area: null,
      kind: "theme",
      sprint_id: null,
      period_id: null,
      slug: "saglik-1a2b3c4d",
    });
    expect(updateTag).toHaveBeenCalledWith("showcase:collections");
    expect(updateTag).toHaveBeenCalledWith(`showcase:collection-id:${ID}`);
  });

  it("kapak seçildiyse yönlendirmez; kapak yüklemesi için kimlik ve sürüm döner (AC-8.1.1-01)", async () => {
    fake.reply("collections.insert", { data: { id: ID, updated_at: VERSION } });
    expect(await create_collection({}, form({}, { with_cover: "1" }))).toEqual({
      created: { id: ID, updated_at: VERSION, href: `/review/collections/${ID}` },
    });
    expect(fake.calls[0].payload).not.toHaveProperty("with_cover");
  });

  it("geçersiz alanda kaydetmez, girilenleri geri verir (AC-8.1.1-04)", async () => {
    const state = await create_collection({}, form({ title: "ab" }));
    expect(state.fieldErrors).toHaveProperty("title");
    expect(state.values?.title).toBe("ab");
    expect(fake.calls).toHaveLength(0);
  });

  it("listede olmayan sprint ya da dönem reddedilir", async () => {
    queries.source_exists.mockResolvedValue({ ok: true, data: false });
    const sprint = await create_collection({}, form({ kind: "sprint", sprint_id: "99" }));
    expect(sprint.fieldErrors).toHaveProperty("sprint_id");
    const period = await create_collection({}, form({ kind: "period", period_id: PERIOD }));
    expect(period.fieldErrors).toHaveProperty("period_id");
    expect(fake.calls).toHaveLength(0);
  });

  it("aynı başlık kaydı engellemez, uyarı adresle taşınır (AC-8.1.1-04)", async () => {
    fake.reply("collections.insert", { data: { id: ID } });
    queries.list_collection_titles.mockResolvedValue({
      ok: true,
      data: [
        { id: ID, title: "Sağlık" },
        { id: P1, title: "SAĞLIK" },
      ],
    });
    await expect(create_collection({}, form())).rejects.toThrow("?same_title=1");
  });

  it("aynı formun ikinci gönderimi yeni kayıt açmaz, ilkine gider", async () => {
    fake.reply("collections.insert", { error: { code: "23505" } });
    fake.reply("collections.select", { data: [{ id: ID }] });
    await expect(create_collection({}, form())).rejects.toThrow(ID);
    expect(fake.calls_to("collections.select")[0].filters).toEqual([
      ["eq", "slug", "saglik-1a2b3c4d"],
    ]);
  });

  it("veritabanı hatasında değerler korunur, anahtar biçimi denetlenir", async () => {
    fake.reply("collections.insert", { error: { code: "XX000" } });
    expect(await create_collection({}, form())).toEqual({
      values: VALUES,
      error: COLLECTION_SAVE_FAILED,
    });
    expect((await create_collection({}, form({}, { key: "x" }))).error).toBe(
      COLLECTION_INVALID_FORM,
    );
  });
});

describe("update_collection", () => {
  it("ekranın bildiği sürüme koşullu günceller, yeni sürümü döner", async () => {
    fake.reply("collections.update", { data: { updated_at: "yeni" } });
    const state = await update_collection({}, edit({ title: "Yeni ad" }));
    expect(state).toMatchObject({ success: true, updated_at: "yeni" });
    const [call] = fake.calls_to("collections.update");
    expect(call.payload).toEqual({
      title: "Yeni ad",
      description: null,
      story_markdown: null,
      color_theme: null,
      area: null,
      sprint_id: null,
      period_id: null,
    });
    expect(call.filters).toEqual([
      ["eq", "id", ID],
      ["eq", "updated_at", VERSION],
    ]);
    expect(updateTag).toHaveBeenCalledWith("showcase:collections");
    expect(updateTag).toHaveBeenCalledWith(`showcase:collection-id:${ID}`);
  });

  it("araya kayıt girdiyse üstüne yazmaz", async () => {
    fake.reply("collections.update", { data: null });
    expect(await update_collection({}, edit())).toMatchObject({
      stale: true,
      error: COLLECTION_STALE_ERROR,
    });
  });

  it("tür formdan değil kayıttan alınır", async () => {
    queries.get_collection.mockResolvedValue(stored({ kind: "sprint", sprint_id: 4 }));
    fake.reply("collections.update", { data: { updated_at: "yeni" } });
    await update_collection({}, edit({ kind: "theme", sprint_id: "4" }));
    expect(fake.calls_to("collections.update")[0].payload).toMatchObject({ sprint_id: 4 });
    // Tür veritabanında kilitli (T-136): güncelleme isteği türü hiç göndermez.
    expect(fake.calls_to("collections.update")[0].payload).not.toHaveProperty("kind");
    // Değişmeyen sprint yeniden aranmaz.
    expect(queries.source_exists).not.toHaveBeenCalled();
  });

  it("değişen sprint listede yoksa reddedilir", async () => {
    queries.get_collection.mockResolvedValue(stored({ kind: "sprint", sprint_id: 4 }));
    queries.source_exists.mockResolvedValue({ ok: true, data: false });
    const state = await update_collection({}, edit({ sprint_id: "5" }));
    expect(state.fieldErrors).toHaveProperty("sprint_id");
    expect(fake.calls).toHaveLength(0);
  });
});

describe("Tema ürünleri (AC-8.1.1-02)", () => {
  it("ürünü sona ekler ve güncel listeyi döner", async () => {
    expect(await add_collection_product(ID, P3)).toEqual({ ok: true, contents: CONTENTS });
    expect(fake.calls[0].payload).toEqual({
      collection_id: ID,
      product_id: P3,
      position: 3072,
    });
    expect(updateTag).toHaveBeenCalledWith("showcase:collections");
    expect(updateTag).toHaveBeenCalledWith(`showcase:collection-id:${ID}`);
  });

  it("zaten ekli ürün yeniden yazılmaz", async () => {
    expect((await add_collection_product(ID, P1)).ok).toBe(true);
    expect(fake.calls).toHaveLength(0);
  });

  it.each([
    ["23514", COLLECTION_PRODUCT_NOT_PUBLISHED],
    ["23505", COLLECTION_PRODUCTS_CHANGED],
  ])("ekleme hatası %s açıklanır, güncel liste yine döner", async (code, error) => {
    fake.reply("collection_products.insert", { error: { code } });
    expect(await add_collection_product(ID, P3)).toEqual({ ok: false, error, contents: CONTENTS });
  });

  it("yalnız istenen ürünü çıkarır", async () => {
    expect((await remove_collection_product(ID, P1)).ok).toBe(true);
    expect(fake.calls[0]).toMatchObject({
      target: "collection_products.delete",
      filters: [
        ["eq", "collection_id", ID],
        ["eq", "product_id", P1],
      ],
    });
  });

  it("taşımayı yazar; satır bu sırada silindiyse bildirir", async () => {
    fake.reply("collection_products.update", { data: [{ product_id: P2 }] });
    expect((await move_collection_product(ID, P2, P1)).ok).toBe(true);
    expect(fake.calls[0].payload).toEqual({ position: 512 });

    fake.reply("collection_products.update", { data: [] });
    expect(await move_collection_product(ID, P2, P1)).toMatchObject({
      ok: false,
      error: COLLECTION_PRODUCTS_CHANGED,
    });
  });

  it("Tema olmayan koleksiyonda ve biçimsiz kimlikte değişiklik yapmaz", async () => {
    expect(await add_collection_product("x", P1)).toMatchObject({ error: COLLECTION_INVALID_FORM });
    queries.get_collection.mockResolvedValue(stored({ kind: "sprint", sprint_id: 4 }));
    expect(await add_collection_product(ID, P3)).toMatchObject({ error: COLLECTION_NOT_THEME });
    expect(fake.calls).toHaveLength(0);
  });
});

describe("yardımcı action'lar", () => {
  it("check_same_title düzenlenen koleksiyonun kendisini saymaz", async () => {
    queries.list_collection_titles.mockResolvedValue({
      ok: true,
      data: [{ id: ID, title: "Sağlık" }],
    });
    expect(await check_same_title("sağlık", null)).toBe(true);
    expect(await check_same_title("sağlık", ID)).toBe(false);
  });

  it("search_candidates metni sınırlar", async () => {
    await search_candidates(`  ${"a".repeat(150)}`);
    expect(queries.list_candidates).toHaveBeenCalledWith("a".repeat(100));
  });
});

describe("hikâye (AC-8.1.3-01)", () => {
  it("formla birlikte kırpılıp kaydedilir", async () => {
    fake.reply("collections.update", { data: { updated_at: "yeni" } });
    await update_collection({}, edit({ story_markdown: "  # Neden?\r\n**Bir arada**  " }));
    expect(fake.calls_to("collections.update")[0].payload).toMatchObject({
      story_markdown: "# Neden?\n**Bir arada**",
    });
  });

  it("1.500 karakteri aşarsa kaydedilmez", async () => {
    const state = await update_collection({}, edit({ story_markdown: "a".repeat(1501) }));
    expect(state.fieldErrors).toHaveProperty("story_markdown");
    expect(fake.calls).toHaveLength(0);
  });
});

describe("set_curator_note (AC-8.1.3-02, -03)", () => {
  const with_note = (curator_note: string | null) =>
    queries.list_collection_items.mockResolvedValue({
      ok: true,
      data: { items: [{ id: P1, curator_note }], hidden_count: 0 },
    });
  const sprint = () =>
    queries.get_collection.mockResolvedValue(stored({ kind: "sprint", sprint_id: 4 }));

  it("yalnız bu koleksiyonun satırına, beklenen nota koşullu yazar", async () => {
    with_note("Eski");
    fake.reply("collection_products.update", { data: [{ product_id: P1 }] });
    expect((await set_curator_note(ID, P1, " Yeni ", "Eski")).ok).toBe(true);
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]).toMatchObject({
      target: "collection_products.update",
      payload: { curator_note: "Yeni" },
      filters: [
        ["eq", "collection_id", ID],
        ["eq", "product_id", P1],
        ["eq", "curator_note", "Eski"],
      ],
    });
  });

  it("boş metin notu siler", async () => {
    with_note("Eski");
    fake.reply("collection_products.update", { data: [{ product_id: P1 }] });
    expect((await set_curator_note(ID, P1, "  ", "Eski")).ok).toBe(true);
    expect(fake.calls[0].payload).toEqual({ curator_note: null });
  });

  it("Sprint'te satır yoksa sıra vermeden açar", async () => {
    sprint();
    with_note(null);
    expect((await set_curator_note(ID, P1, "Not", null)).ok).toBe(true);
    expect(fake.calls[0].filters).toContainEqual(["is", "curator_note", null]);
    expect(fake.calls_to("collection_products.insert")[0].payload).toEqual({
      collection_id: ID,
      product_id: P1,
      curator_note: "Not",
    });
  });

  it("Sprint'te satır o sırada açıldıysa üstüne yazmaz", async () => {
    sprint();
    with_note(null);
    fake.reply("collection_products.insert", { error: { code: "23505" } });
    expect(await set_curator_note(ID, P1, "Not", null)).toMatchObject({
      ok: false,
      error: CURATOR_NOTE_CHANGED,
    });
  });

  it("Tema'da satır o sırada silindiyse yeniden açmaz", async () => {
    with_note(null);
    expect(await set_curator_note(ID, P1, "Not", null)).toMatchObject({
      error: CURATOR_NOTE_CHANGED,
    });
    expect(fake.calls_to("collection_products.insert")).toHaveLength(0);
  });

  it("not değişmişse ya da ürün koleksiyonda değilse yazmaz, güncel listeyi döner", async () => {
    with_note("Başkasının notu");
    expect(await set_curator_note(ID, P1, "Benim", "Eski")).toMatchObject({
      ok: false,
      error: CURATOR_NOTE_CHANGED,
      contents: { items: [{ curator_note: "Başkasının notu" }] },
    });
    expect(await set_curator_note(ID, P3, "Not", null)).toMatchObject({
      error: CURATOR_NOTE_NOT_MEMBER,
    });
    expect(fake.calls).toHaveLength(0);
  });

  it("aynı not ikinci kez gelirse yeniden yazılmaz", async () => {
    with_note("Not");
    expect((await set_curator_note(ID, P1, "Not", null)).ok).toBe(true);
    expect(fake.calls).toHaveLength(0);
  });

  it("160 karakteri aşan not ve biçimsiz kimlik reddedilir; veritabanı hatası açıklanır", async () => {
    with_note(null);
    expect((await set_curator_note(ID, P1, "a".repeat(161), null)).ok).toBe(false);
    expect(await set_curator_note("x", P1, "Not", null)).toMatchObject({
      error: COLLECTION_INVALID_FORM,
    });
    expect(fake.calls).toHaveLength(0);
    fake.reply("collection_products.update", { error: { code: "XX000" } });
    expect(await set_curator_note(ID, P1, "Not", null)).toMatchObject({
      error: CURATOR_NOTE_FAILED,
    });
  });
});

describe("renk teması (AC-8.1.1-01)", () => {
  it("seçilen tema kaydedilir", async () => {
    fake.reply("collections.update", { data: { updated_at: "yeni" } });
    await update_collection({}, edit({ color_theme: "dark" }));
    expect(fake.calls_to("collections.update")[0].payload).toMatchObject({ color_theme: "dark" });
  });

  it("listede olmayan tema kaydedilmez", async () => {
    const state = await update_collection({}, edit({ color_theme: "mor" }));
    expect(state.fieldErrors).toHaveProperty("color_theme");
    expect(fake.calls).toHaveLength(0);
  });
});
