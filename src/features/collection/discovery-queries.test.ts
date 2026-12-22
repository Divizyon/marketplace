import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { discovery_page_href, parse_discovery_page } from "./discovery-paths";
import {
  DISCOVERY_PAGE_SIZE,
  list_discovery_page,
  list_product_collections,
  load_home_collections,
  load_related_products,
  STRIP_LIMIT,
} from "./discovery-queries";

import { COLLECTION_COVER_BUCKET } from "./cover-rules";
import { PUBLIC_COLLECTION_PATH } from "./paths";

vi.mock("server-only", () => ({}));

const sign = vi.fn();
vi.mock("@/shared/product-images/signed-urls", () => ({
  signStorageKeys: (...args: unknown[]) => sign(...args),
}));

/** Sorgu zincirini kaydeder; cevabı `answer` tabloya ve çağrılara göre verir. */
type Call = [method: string, ...args: unknown[]];
type Answer = { data?: unknown; count?: number; error?: { message: string } | null };
let answer: (table: string, calls: Call[]) => Answer;
let queries: { table: string; calls: Call[] }[];

function from(table: string) {
  const calls: Call[] = [];
  queries.push({ table, calls });
  const chain: unknown = new Proxy(
    {},
    {
      get: (_, method: string) =>
        method === "then"
          ? (resolve: (value: unknown) => void) =>
              resolve({ data: null, count: null, error: null, ...answer(table, calls) })
          : (...args: unknown[]) => {
              calls.push([method, ...args]);
              return chain;
            },
    },
  );
  return chain;
}
vi.mock("@/lib/supabase/server", () => {
  const client = { schema: () => ({ from: (table: string) => from(table) }) };
  return {
    createClient: async () => client,
    createPublicClient: () => client,
  };
});

const has = (calls: Call[], ...expected: Call) =>
  calls.some((call) => JSON.stringify(call) === JSON.stringify(expected));
const value_of = (calls: Call[], column: string) =>
  calls.find(([method, name]) => method === "eq" && name === column)?.[2];

const collection = (id: string) => ({
  id,
  slug: `${id}-slug`,
  title: `${id} başlık`,
  description: " ",
  color_theme: null,
  cover_path: null as string | null,
});
const product = (id: string) => ({
  id,
  slug: `${id}-slug`,
  name: id,
  summary: "Özet",
  category: "web",
  maturity: "beta",
});

beforeEach(() => {
  queries = [];
  answer = () => ({ data: [] });
  sign.mockResolvedValue(new Map());
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe("load_home_collections", () => {
  it("öne çıkanı ilk 4 Yayında ürünüyle, koleksiyon sırasında verir (AC-8.2.2-01)", async () => {
    answer = (table, calls) => {
      if (table === "public_collections") return { data: [collection("c1")] };
      if (table === "public_collection_products") {
        return has(calls, "select", "product_id")
          ? { data: [{ product_id: "p2" }, { product_id: "p1" }] }
          : { count: 7 };
      }
      if (table === "categories") return { data: [{ code: "web", label: "Web uygulaması" }] };
      if (table === "public_products") {
        return { data: [product("p1"), { ...product("p2"), category: "unknown" }] };
      }
      return { data: [{ product_id: "p2", storage_key: "p2/kapak.webp" }] };
    };
    sign.mockResolvedValue(new Map([["p2/kapak.webp", "https://imzali"]]));

    const { featured, strip } = await load_home_collections();

    expect(featured).toMatchObject({ id: "c1", description: null });
    expect(featured?.products.map(({ category }) => category)).toEqual(["Diğer", "Web uygulaması"]);
    expect(featured?.products.map(({ id, coverUrl }) => [id, coverUrl])).toEqual([
      ["p2", "https://imzali"],
      ["p1", null],
    ]);
    const members = queries.find(({ calls }) => has(calls, "select", "product_id"))!.calls;
    expect(has(members, "eq", "product_status", "published")).toBe(true);
    expect(has(members, "order", "position")).toBe(true);
    expect(has(members, "limit", 4)).toBe(true);
    expect(strip).toEqual([
      { ...collection("c1"), description: null, cover_url: null, product_count: 7 },
    ]);
  });

  it("koleksiyon kapağını kendi bucket'ından tek istekte imzalar (AC-8.1.1-01)", async () => {
    answer = (table, calls) => {
      if (table === "public_collections") {
        return {
          data: has(calls, "eq", "is_featured", true)
            ? [{ ...collection("c1"), cover_path: "c1/kapak.jpg" }]
            : [{ ...collection("c1"), cover_path: "c1/kapak.jpg" }, collection("c2")],
        };
      }
      return { data: [], count: 0 };
    };
    sign.mockImplementation(async (_client: unknown, keys: string[], bucket?: string) =>
      bucket === COLLECTION_COVER_BUCKET
        ? new Map(keys.map((key) => [key, `imzali:${key}`]))
        : new Map(),
    );

    const { featured, strip } = await load_home_collections();

    expect(featured?.cover_url).toBe("imzali:c1/kapak.jpg");
    expect(strip.map(({ id, cover_url }) => [id, cover_url])).toEqual([
      ["c1", "imzali:c1/kapak.jpg"],
      ["c2", null],
    ]);
    expect(sign).toHaveBeenCalledWith(expect.anything(), ["c1/kapak.jpg"], COLLECTION_COVER_BUCKET);
  });

  it("öne çıkan yoksa null döner; şerit sınırlıdır", async () => {
    answer = (table, calls) => {
      if (table === "public_collections") {
        return { data: has(calls, "eq", "is_featured", true) ? [] : [collection("c1")] };
      }
      return { count: 1 };
    };
    const { featured, strip } = await load_home_collections();
    expect(featured).toBeNull();
    expect(strip).toHaveLength(1);
    expect(queries.some(({ calls }) => has(calls, "limit", STRIP_LIMIT))).toBe(true);
  });

  it("okuma hatasında vitrini bozmaz: alanlar boş döner", async () => {
    answer = () => ({ error: { message: "kapalı" } });
    await expect(load_home_collections()).resolves.toEqual({
      featured: null,
      areas: [],
      strip: [],
    });
  });

  it("alanı seçilmiş koleksiyonları Yazılım, Yeni Medya, Animasyon sırasıyla verir (T-137)", async () => {
    answer = (table, calls) => {
      if (table !== "public_collections") return { data: [] };
      if (!has(calls, "not", "area", "is", null)) return { data: [] };
      return {
        data: [
          { ...collection("a1"), area: "animasyon" },
          { ...collection("y1"), area: "yeni_medya" },
          { ...collection("s1"), area: "yazilim" },
          { ...collection("x1"), area: "bilinmeyen" },
          { ...collection("s2"), area: "yazilim" },
        ],
      };
    };
    const { areas } = await load_home_collections();
    expect(areas.map(({ id, area }) => [id, area])).toEqual([
      ["s1", "yazilim"],
      ["s2", "yazilim"],
      ["y1", "yeni_medya"],
      ["a1", "animasyon"],
    ]);
    const query = queries.find(({ calls }) => has(calls, "not", "area", "is", null))!.calls;
    expect(
      has(query, "select", "id, slug, title, description, color_theme, cover_path, area"),
    ).toBe(true);
  });

  it("sayı okunamazsa kart kalır, sayı null olur", async () => {
    answer = (table, calls) => {
      if (table !== "public_collections") return { error: { message: "kapalı" } };
      return { data: has(calls, "eq", "is_featured", true) ? [] : [collection("c1")] };
    };
    const { strip } = await load_home_collections();
    expect(strip[0].product_count).toBeNull();
  });
});

describe("list_discovery_page", () => {
  it("sayfa aralığını ister ve fazla satırı yalnızca sonraki sayfa için kullanır", async () => {
    answer = (table) =>
      table === "public_collections"
        ? { data: Array.from({ length: DISCOVERY_PAGE_SIZE + 1 }, (_, i) => collection(`c${i}`)) }
        : { count: 2 };
    const result = await list_discovery_page(2);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.items).toHaveLength(DISCOVERY_PAGE_SIZE);
    expect(result.data.has_next).toBe(true);
    expect(has(queries[0].calls, "range", DISCOVERY_PAGE_SIZE, DISCOVERY_PAGE_SIZE * 2)).toBe(true);
  });

  it("yüklenmiş kapağı olmayan koleksiyonun kapağı en çok beğenilen ürünün görseli olur", async () => {
    answer = (table, calls) => {
      if (table === "public_collections") {
        return { data: [collection("c1"), { ...collection("c2"), cover_path: "c2/kapak.webp" }] };
      }
      if (table === "public_collection_products") {
        return has(calls, "select", "collection_id, product_id")
          ? {
              data: [
                { collection_id: "c1", product_id: "a" },
                { collection_id: "c1", product_id: "b" },
              ],
            }
          : { count: 2 };
      }
      if (table === "public_product_images") {
        return {
          data: [
            { product_id: "a", storage_key: "a.webp" },
            { product_id: "b", storage_key: "b.webp" },
          ],
        };
      }
      if (table === "public_product_likes") return { data: [{ product_id: "b", likes: 3 }] };
      return { data: [] };
    };
    sign.mockImplementation(
      async (_: unknown, keys: string[]) =>
        new Map(keys.map((key) => [key, `https://imzali/${key}`])),
    );
    const result = await list_discovery_page(1);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.items.map((item) => item.cover_url)).toEqual([
      "https://imzali/b.webp",
      // Yüklenmiş kapağı olan koleksiyon kendi kapağını korur.
      "https://imzali/c2/kapak.webp",
    ]);
  });

  it("hatayı döndürür", async () => {
    answer = () => ({ error: { message: "kapalı" } });
    expect((await list_discovery_page(1)).ok).toBe(false);
  });
});

describe("ürün detayı (AC-8.2.2-03)", () => {
  it("koleksiyonları önce öne çıkan, sonra başlık sırasıyla ister", async () => {
    answer = (table) =>
      table === "public_collection_products"
        ? { data: [{ collection_id: "c1" }] }
        : { data: [collection("c1")] };
    expect(await list_product_collections("p1")).toHaveLength(1);
    const orders = queries[1].calls.filter(([method]) => method === "order");
    expect(orders.map(([, column]) => column)).toEqual(["is_featured", "title", "id"]);
  });

  it("koleksiyonu olmayan üründe öneri vermez", async () => {
    expect(await load_related_products("yalniz")).toBeNull();
    expect(queries.every(({ table }) => table === "public_collection_products")).toBe(true);
  });

  it("başka ürünü olan ilk koleksiyondan önerir, ürünün kendisini dışlar", async () => {
    answer = (table, calls) => {
      if (table === "public_collections") return { data: [collection("c1"), collection("c2")] };
      if (table === "public_products") return { data: [product("p2")] };
      if (table === "public_product_images") return { data: [] };
      if (value_of(calls, "product_id")) {
        return { data: [{ collection_id: "c1" }, { collection_id: "c2" }] };
      }
      return { data: value_of(calls, "collection_id") === "c2" ? [{ product_id: "p2" }] : [] };
    };
    const related = await load_related_products("p1");
    expect(related?.collection.id).toBe("c2");
    expect(related?.products.map(({ id }) => id)).toEqual(["p2"]);
    expect(queries.filter(({ calls }) => has(calls, "neq", "product_id", "p1"))).toHaveLength(2);
  });
});

describe("adresler", () => {
  it("sayfa numarasını doğrular; ilk sayfa parametresizdir", () => {
    expect(["3", ["2", "5"], "0", "-1", "abc", "1e9", undefined].map(parse_discovery_page)).toEqual(
      [3, 2, 1, 1, 1, 1, 1],
    );
    expect(discovery_page_href(1)).toBe("/collections");
    expect(discovery_page_href(2)).toBe("/collections?page=2");
    expect(PUBLIC_COLLECTION_PATH("yaz-1a2b")).toBe("/collections/yaz-1a2b");
  });
});
