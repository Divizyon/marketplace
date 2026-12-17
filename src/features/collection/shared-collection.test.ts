// @vitest-environment node
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { tables, calls, sign } = vi.hoisted(() => ({
  tables: {} as Record<string, unknown>,
  calls: [] as unknown[][],
  sign: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/shared/product-images/signed-urls", () => ({ signStorageKeys: sign }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    schema: () => ({
      from: (table: string) => {
        const chain: Record<string, unknown> = {
          then: (resolve: (value: unknown) => unknown) =>
            Promise.resolve(tables[table]).then(resolve),
        };
        for (const name of ["select", "eq", "in", "order", "limit", "maybeSingle"]) {
          chain[name] = (...args: unknown[]) => {
            calls.push([table, name, ...args]);
            return chain;
          };
        }
        return chain;
      },
    }),
  }),
}));

import { COLLECTION_COVER_BUCKET } from "./cover-rules";
import {
  get_shared_collection,
  list_shared_products,
  read_collection_cover_data,
} from "./shared-collection";

const [A, B, C] = ["1", "2", "3"].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
const row = (id: string, extra = {}) => ({
  id,
  name: `Ürün ${id.at(-1)}`,
  summary: null,
  maturity: "beta",
  status: "published",
  ...extra,
});

beforeEach(async () => {
  calls.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
  sign.mockReset().mockResolvedValue(
    new Map([
      ["a-key", "https://depo.test/a?token=gizli"],
      ["b-key", "https://depo.test/b?token=gizli"],
    ]),
  );
  Object.assign(tables, {
    public_collection_products: {
      data: [A, B, C].map((product_id) => ({ product_id })),
      count: 8,
      error: null,
    },
    // Görünüm sırasız döner; C vitrinden kalkmış.
    public_products: { data: [row(B, { status: "archived" }), row(A)], error: null },
    public_product_images: {
      data: [
        { product_id: A, storage_key: "a-key" },
        { product_id: B, storage_key: "b-key" },
      ],
      error: null,
    },
  });
  const png = await sharp({ create: { width: 900, height: 900, channels: 3, background: "red" } })
    .png()
    .toBuffer();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url.includes("/a") ? new Response(new Uint8Array(png)) : new Response(null, { status: 500 }),
    ),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("list_shared_products", () => {
  it("koleksiyon sırasını korur, toplamı döner, arşivi rozetler", async () => {
    const result = await list_shared_products("k", 6);
    if (!result.ok) throw new Error(result.error);
    expect(calls).toContainEqual(["public_collection_products", "limit", 6]);
    expect(result.data.total).toBe(8);
    expect(result.data.products.map(({ id, badge }) => [id, badge])).toEqual([
      [A, "Beta"],
      [B, "Arşiv"],
    ]);
  });

  it("published_only arşivi sorguda eler; varsayılan elemez", async () => {
    const filter = ["public_collection_products", "eq", "product_status", "published"];
    await list_shared_products("k", 6);
    expect(calls).not.toContainEqual(filter);
    await list_shared_products("k", 6, { published_only: true });
    expect(calls).toContainEqual(filter);
  });

  it("kapağı küçültüp gömer; okunamayan kapak null, imzalı adres loga yazılmaz", async () => {
    const result = await list_shared_products("k", 6);
    if (!result.ok) throw new Error(result.error);
    const [first, second] = result.data.products;
    const bytes = Buffer.from(first?.cover?.split(",")[1] ?? "", "base64");
    expect(await sharp(bytes).metadata()).toMatchObject({
      format: "jpeg",
      width: 480,
      height: 270,
    });
    expect(second?.cover).toBeNull();
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("gizli");
  });
});

describe("get_shared_collection", () => {
  it("biçimsiz adresi sorgulamaz", async () => {
    for (const slug of ["", "A b", "a--b", "../x"]) {
      expect(await get_shared_collection(slug)).toEqual({ ok: true, data: null });
    }
    expect(calls).toEqual([]);
  });

  it("görünümde yoksa null, izin null ise kapalı", async () => {
    tables.public_collections = { data: null, error: null };
    expect(await get_shared_collection("saglik")).toEqual({ ok: true, data: null });
    tables.public_collections = {
      data: { id: "k", slug: "saglik", title: "Sağlık", description: null, allow_embed: null },
      error: null,
    };
    expect(await get_shared_collection("saglik")).toMatchObject({ data: { allow_embed: false } });
  });
});

describe("read_collection_cover_data (AC-8.2.3-01)", () => {
  it("koleksiyon kapağını kendi bucket'ından imzalar; imzalanamazsa null", async () => {
    sign.mockResolvedValue(new Map([["k/kapak.jpg", null]]));
    expect(await read_collection_cover_data("k/kapak.jpg")).toBeNull();
    expect(sign).toHaveBeenCalledWith(expect.anything(), ["k/kapak.jpg"], COLLECTION_COVER_BUCKET);
  });
});
