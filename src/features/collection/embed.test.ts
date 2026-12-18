// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fail, ok } from "@/shared/result";
import { fake_db } from "./__fixtures__/db";

const { db, shared } = vi.hoisted(() => ({
  db: { current: null as unknown },
  shared: { get_shared_collection: vi.fn(), list_shared_products: vi.fn() },
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));
vi.mock("./shared-collection", () => shared);

import { embed_response, follow_embed_product } from "./embed";
import { EMBED_CLOSED_TITLE, EMBED_FAILED_TITLE } from "./embed-page";

const SLUG = "saglik-1a2b3c4d";
const ID = "00000000-0000-4000-8000-0000000000aa";
const PRODUCT = "00000000-0000-4000-8000-000000000001";
const COLLECTION = { id: ID, slug: SLUG, title: "Sağlık", description: null, allow_embed: true };
const CONTENTS = {
  total: 9,
  products: [{ id: PRODUCT, name: "Örnek Ürün", summary: "Kısa özet", badge: "Beta", cover: null }],
};

const fake = fake_db();
const accesses = () => fake.calls_to("rpc.record_collection_access").map((call) => call.payload);

beforeEach(() => {
  fake.reset();
  db.current = fake.client;
  shared.get_shared_collection.mockReset().mockResolvedValue(ok(COLLECTION));
  shared.list_shared_products.mockReset().mockResolvedValue(ok(CONTENTS));
});

describe("embed_response (US-8.2.3)", () => {
  it("yayındaki ilk 6 ürünü ister; kart sayaçlı adresi yeni sekmede açar", async () => {
    const response = await embed_response(SLUG, null);
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(shared.list_shared_products).toHaveBeenCalledWith(ID, 6, { published_only: true });
    expect(body).toContain(
      `href="/embed/collections/${SLUG}/go/${PRODUCT}" target="_blank" rel="noopener"`,
    );
    expect(body).toContain("Örnek Ürün");
    expect(body).toContain(`href="/collections/${SLUG}"`);
  });

  it("açık ve koyu tema", async () => {
    expect(await (await embed_response(SLUG, "dark")).text()).toContain("color-scheme:dark");
    expect(await (await embed_response(SLUG, "x")).text()).toContain("color-scheme:light");
  });

  it("her sitede çerçevelenir; çerez, betik ve dış kaynak yoktur, saklanmaz", async () => {
    const response = await embed_response(SLUG, null);
    const policy = response.headers.get("Content-Security-Policy");
    expect(policy).toContain("frame-ancestors *");
    expect(policy).toContain("default-src 'none'");
    expect(policy).not.toContain("script-src");
    expect(response.headers.get("Set-Cookie")).toBeNull();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.text();
    expect(body).not.toContain("<script");
    expect(body).not.toMatch(/(src|href)="https?:/);
  });

  it("veritabanından gelen metni HTML olarak çalıştırmaz", async () => {
    const attack = `"><img src=x onerror=alert(1)>`;
    shared.get_shared_collection.mockResolvedValue(ok({ ...COLLECTION, title: attack }));
    shared.list_shared_products.mockResolvedValue(
      ok({
        total: 1,
        products: [{ id: PRODUCT, name: attack, summary: attack, badge: attack, cover: attack }],
      }),
    );
    expect(await (await embed_response(SLUG, null)).text()).not.toContain("<img src=x");
  });

  it("görüntülemeyi embed kanalıyla sayar; sayım hatası sayfayı bozmaz", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fake.reply("rpc.record_collection_access", { error: { message: "x" } });
    expect((await embed_response(SLUG, null)).status).toBe(200);
    expect(accesses()).toEqual([{ p_collection_id: ID, p_channel: "embed" }]);
  });

  it("kapalı ya da izinsiz koleksiyon: aynı bilgilendirme, başlık görünmez, sayılmaz", async () => {
    for (const data of [null, { ...COLLECTION, allow_embed: false }]) {
      shared.get_shared_collection.mockResolvedValue(ok(data));
      const response = await embed_response(SLUG, "dark");
      const body = await response.text();
      expect(response.status).toBe(404);
      expect(response.headers.get("Content-Security-Policy")).toContain("frame-ancestors *");
      expect(EMBED_CLOSED_TITLE).toBe("Koleksiyon artık yayında değil");
      expect(body).toContain(EMBED_CLOSED_TITLE);
      expect(body).not.toContain("Sağlık");
    }
    expect(accesses()).toEqual([]);
    expect(shared.list_shared_products).not.toHaveBeenCalled();
  });

  it("okuma hatasında bilgilendirme gösterir", async () => {
    shared.get_shared_collection.mockResolvedValue(fail("x"));
    const first = await embed_response(SLUG, null);
    expect(first.status).toBe(503);
    expect(await first.text()).toContain(EMBED_FAILED_TITLE);

    shared.get_shared_collection.mockResolvedValue(ok(COLLECTION));
    shared.list_shared_products.mockResolvedValue(fail("x"));
    expect((await embed_response(SLUG, null)).status).toBe(503);
  });
});

describe("follow_embed_product", () => {
  beforeEach(() => fake.reply("public_products.select", { data: [{ slug: "ornek-urun" }] }));

  it("ürün açılışını sayar ve ürün sayfasına gider", async () => {
    expect(await follow_embed_product(SLUG, PRODUCT)).toBe("/showcase/ornek-urun");
    expect(accesses()).toEqual([
      { p_collection_id: ID, p_channel: "embed", p_product_id: PRODUCT },
    ]);
  });

  it("gömme kapandıysa saymaz, ürün yine açılır", async () => {
    shared.get_shared_collection.mockResolvedValue(ok({ ...COLLECTION, allow_embed: false }));
    expect(await follow_embed_product(SLUG, PRODUCT)).toBe("/showcase/ornek-urun");
    expect(accesses()).toEqual([]);
  });

  it("vitrinde olmayan ya da biçimsiz üründe koleksiyon sayfasına döner", async () => {
    fake.reply("public_products.select", { data: [] });
    expect(await follow_embed_product(SLUG, PRODUCT)).toBe(`/collections/${SLUG}`);
    expect(await follow_embed_product("//kotu.example", "x")).toBe(
      "/collections/%2F%2Fkotu.example",
    );
    expect(accesses()).toEqual([]);
  });
});
