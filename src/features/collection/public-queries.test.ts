// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "./__fixtures__/db";

const { db } = vi.hoisted(() => ({ db: { current: null as unknown } }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => db.current,
  createPublicClient: () => db.current,
}));
vi.mock("@/shared/product-images/public-signed-urls", () => ({
  signPublicStorageKeys: async (keys: string[]) =>
    new Map(keys.map((key) => [key, `https://storage.example/${key}`])),
}));

import {
  get_public_collection,
  get_public_collection_page,
  get_public_collection_summary,
} from "./public-queries";
import { PUBLIC_COLLECTION_LOAD_FAILED, type PublicCollectionPage } from "./public-types";

const ID = "00000000-0000-4000-8000-0000000000aa";

function member(product_id: string, extra: Record<string, unknown> = {}) {
  return { product_id, curator_note: null, product_status: "published", ...extra };
}
function product(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    slug: `urun-${id}`,
    name: `Ürün ${id}`,
    summary: "Özet",
    category: "web",
    maturity: "beta",
    platform: "web",
    platforms: ["web"],
    ...extra,
  };
}

const fake = fake_db();
beforeEach(() => {
  fake.reset();
  db.current = fake.client;
  vi.spyOn(console, "error").mockImplementation(() => {});
  fake.reply("categories.select", {
    data: [
      { code: "web", label: "Web uygulaması" },
      { code: "game", label: "Oyun" },
      { code: "ai", label: "Yapay zekâ" },
    ],
  });
  fake.reply("maturity_levels.select", {
    data: [
      { code: "demo", label: "Demo" },
      { code: "beta", label: "Beta" },
    ],
  });
  fake.reply("platforms.select", {
    data: [
      { code: "web", label: "Web" },
      { code: "ios", label: "iOS" },
    ],
  });
});

async function read(raw: Record<string, string | string[]> = {}): Promise<PublicCollectionPage> {
  const result = await get_public_collection_page(ID, raw);
  if (!result.ok) throw new Error(result.error);
  return result.data;
}
const ids = (page: PublicCollectionPage) => page.products.map(({ id }) => id);

describe("get_public_collection", () => {
  it("yalnız herkese açık görünümden, adresle okur", async () => {
    fake.reply("public_collections.select", {
      data: {
        id: ID,
        slug: "ai",
        title: "AI",
        kind: "theme",
        color_theme: "dark",
        allow_embed: null,
      },
    });
    expect(await get_public_collection("ai")).toMatchObject({
      ok: true,
      data: { id: ID, title: "AI", color_theme: "dark", allow_embed: false },
    });
    // Kapak yüklenmemişse kapak ürünü için üyelik de okunur.
    expect(fake.calls.map(({ target }) => target)).toEqual([
      "public_collections.select",
      "public_collection_products.select",
    ]);
    expect(fake.calls[0].filters).toContainEqual(["eq", "slug", "ai"]);
  });

  it("kapak varsa imzalı adresini, yoksa null verir (AC-8.2.1-01)", async () => {
    const row = { id: ID, slug: "ai", title: "AI", kind: "theme", color_theme: null };
    fake.reply("public_collections.select", { data: { ...row, cover_path: `${ID}/k.jpg` } });
    expect(await get_public_collection("ai")).toMatchObject({
      data: { cover_url: `https://storage.example/${ID}/k.jpg` },
    });
    fake.reply("public_collections.select", { data: { ...row, cover_path: null } });
    expect(await get_public_collection("bi")).toMatchObject({ data: { cover_url: null } });
  });

  it("yayında olmayan ya da olmayan koleksiyonda null, okuma hatasında mesaj döner", async () => {
    expect(await get_public_collection("yok")).toEqual({ ok: true, data: null });
    fake.reply("public_collections.select", { error: { code: "XX000" } });
    expect(await get_public_collection("hata")).toEqual({
      ok: false,
      error: PUBLIC_COLLECTION_LOAD_FAILED,
    });
  });
});

describe("get_public_collection_page", () => {
  it("koleksiyon sırasını, küratör notunu, arşiv bilgisini, etiketi ve kapağı verir", async () => {
    fake.reply("public_collection_products.select", {
      data: [
        member("b", { curator_note: " Bak " }),
        member("a", { product_status: "archived" }),
        member("kalkan"),
      ],
    });
    fake.reply("public_products.select", { data: [product("a"), product("b")] });
    fake.reply("public_product_images.select", {
      data: [{ product_id: "b", storage_key: "b.webp" }],
    });
    const page = await read();
    expect(page.products).toMatchObject([
      {
        id: "b",
        curator_note: "Bak",
        archived: false,
        category: "Web uygulaması",
        platforms: [{ code: "web", label: "Web" }],
        cover_url: "https://storage.example/b.webp",
      },
      { id: "a", curator_note: null, archived: true, cover_url: null },
    ]);
    expect(page).toMatchObject({ total: 2, matched: 2, page_count: 1 });
    expect(fake.calls_to("public_collection_products.select")[0].filters).toEqual([
      ["eq", "collection_id", ID],
      ["order", "position"],
    ]);
  });

  it("24 üründen sonra sayfalar; kapaklar yalnız gösterilen sayfa için okunur", async () => {
    const all = Array.from({ length: 25 }, (_, index) => String(index));
    fake.reply("public_collection_products.select", { data: all.map((id) => member(id)) });
    fake.reply("public_products.select", { data: all.map((id) => product(id)) });
    expect((await read()).products).toHaveLength(24);
    fake.calls.length = 0;
    const second = await read({ page: "2" });
    expect(ids(second)).toEqual(["24"]);
    expect(second).toMatchObject({ total: 25, page_count: 2 });
    expect(fake.calls_to("public_product_images.select")[0].filters).toContainEqual([
      "in",
      "product_id",
      ["24"],
    ]);
  });

  it("filtreler VE, aynı filtrenin değerleri veya ile birleşir; seçenekler koleksiyondakilerdir", async () => {
    fake.reply("public_collection_products.select", {
      data: [member("a"), member("b"), member("c")],
    });
    fake.reply("public_products.select", {
      data: [
        product("a", { platforms: ["web", "ios"] }),
        product("b", { category: "game" }),
        product("c", { maturity: "demo" }),
      ],
    });
    const page = await read({ category: ["web", "game", "ai"], maturity: "beta" });
    expect(ids(page)).toEqual(["a", "b"]);
    expect(page).toMatchObject({ total: 3, matched: 2 });
    expect(page.options.category.map(({ value }) => value)).toEqual(["web", "game"]);
    expect(page.query.category).toEqual(["web", "game"]);
    expect(ids(await read({ platform: "ios" }))).toEqual(["a"]);
  });

  it("aramayı veritabanında yapar, koleksiyon sırasını korur ve 100'den fazla sonucu okur", async () => {
    fake.reply("public_collection_products.select", {
      data: [member("a"), member("b"), member("c")],
    });
    fake.reply("public_products.select", { data: [product("a"), product("b"), product("c")] });
    fake.reply(
      "rpc.list_public_products",
      { data: Array.from({ length: 100 }, (_, i) => ({ id: i === 0 ? "c" : `x${i}` })) },
      { data: [{ id: "a" }] },
    );
    expect(ids(await read({ q: "  İstanbul  kart " }))).toEqual(["a", "c"]);
    const calls = fake.calls_to("rpc.list_public_products");
    expect(calls.map(({ payload }) => payload)).toEqual([
      { p_query: "İstanbul kart", p_limit: 100, p_offset: 0 },
      { p_query: "İstanbul kart", p_limit: 100, p_offset: 100 },
    ]);
  });

  it("boş koleksiyonda ürün sorgusu yapmaz", async () => {
    expect(await read()).toMatchObject({ products: [], total: 0, page_count: 0 });
    expect(fake.calls_to("public_products.select")).toHaveLength(0);
  });

  it.each(["public_collection_products.select", "categories.select", "public_products.select"])(
    "%s hatasında mesaj döner",
    async (target) => {
      fake.reply("public_collection_products.select", { data: [member("a")] });
      fake.reply(target, { error: { code: "XX000" } });
      expect(await get_public_collection_page(ID, {})).toEqual({
        ok: false,
        error: PUBLIC_COLLECTION_LOAD_FAILED,
      });
    },
  );
});

describe("get_public_collection_summary (AC-8.2.4-01)", () => {
  const RPC = "rpc.get_public_collection_summary";

  it("satırları veritabanının sırasıyla gruplar", async () => {
    fake.reply(RPC, {
      data: [
        { facet: "total", label: null, product_count: 3 },
        { facet: "maturity", label: "Demo", product_count: 1 },
        { facet: "maturity", label: "Beta", product_count: 2 },
        { facet: "category", label: "Oyun", product_count: 3 },
        { facet: "technology", label: "React", product_count: 2 },
      ],
    });
    expect(await get_public_collection_summary(ID)).toEqual({
      product_count: 3,
      maturities: [
        { label: "Demo", count: 1 },
        { label: "Beta", count: 2 },
      ],
      categories: [{ label: "Oyun", count: 3 }],
      technologies: [{ label: "React", count: 2 }],
    });
    expect(fake.calls_to(RPC)[0].payload).toEqual({ p_collection_id: ID });
  });

  it("satır yoksa ya da okunamazsa şerit çizilmez", async () => {
    expect(await get_public_collection_summary(ID)).toBeNull();
    fake.reply(RPC, { error: { code: "XX000" } });
    expect(await get_public_collection_summary(ID)).toBeNull();
  });
});
