import { beforeEach, describe, expect, it, vi } from "vitest";
import { listMyProducts } from "./queries";

vi.mock("server-only", () => ({}));

const PRODUCTS = [
  {
    id: "p1",
    name: "A",
    category: "web",
    status: "draft",
    rejection_reason: null,
    updated_at: "t",
  },
  {
    id: "p2",
    name: "B",
    category: "other",
    status: "draft",
    rejection_reason: null,
    updated_at: "t",
  },
];
const tables: Record<string, { data: unknown; error: null | { message: string }; count?: number }> =
  {};

// Her tablo kendi sonucunu döner; zincirin her adımı kendini, `await` sonucu çözer.
function chain(result: unknown) {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "in", "order", "range"]) q[m] = () => q;
  q.then = (resolve: (v: unknown) => void) => resolve(result);
  return q;
}
const createSignedUrls = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    schema: () => ({ from: (t: string) => chain(tables[t]) }),
    storage: { from: () => ({ createSignedUrls }) },
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  tables.products = { data: PRODUCTS, error: null, count: 2 };
  tables.categories = {
    data: [
      { code: "web", label: "Web" },
      { code: "other", label: "Diğer" },
    ],
    error: null,
  };
  tables.product_images = { data: [{ product_id: "p1", storage_key: "k/p1" }], error: null };
  createSignedUrls.mockResolvedValue({
    data: [{ path: "k/p1", signedUrl: "https://example.test/p1", error: null }],
    error: null,
  });
});

describe("listMyProducts · kapak ve kategori (AC-1.1.3-01)", () => {
  it("kategori kodunu okunur adla, kapağı imzalı URL'yle döner; kapaksız ürün null", async () => {
    const r = await listMyProducts("u1", { status: null, page: 1 });
    if (!r.ok) throw new Error("ok bekleniyordu");
    expect(r.data.items.map((i) => i.category)).toEqual(["Web", "Diğer"]);
    expect(r.data.items.map((i) => i.cover_url)).toEqual(["https://example.test/p1", null]);
  });

  it("sözlük okunamazsa liste çalışır, kategori kodla görünür", async () => {
    tables.categories = { data: null, error: { message: "boom" } };
    const r = await listMyProducts("u1", { status: null, page: 1 });
    if (!r.ok) throw new Error("ok bekleniyordu");
    expect(r.data.items.map((i) => i.category)).toEqual(["web", "other"]);
  });

  it("birden fazla kapak satırı varsa ilk (sıralı) satırı kullanır", async () => {
    tables.product_images = {
      data: [
        { product_id: "p1", storage_key: "k/ilk" },
        { product_id: "p1", storage_key: "k/ikinci" },
      ],
      error: null,
    };
    await listMyProducts("u1", { status: null, page: 1 });
    expect(createSignedUrls).toHaveBeenCalledWith(["k/ilk"], expect.any(Number));
  });

  it("logo varsa ikon logodan, yoksa kapaktan imzalanır (T-156)", async () => {
    tables.product_images = {
      data: [
        { product_id: "p1", storage_key: "k/kapak", kind: "cover" },
        { product_id: "p1", storage_key: "k/logo", kind: "logo" },
        { product_id: "p2", storage_key: "k/p2-kapak", kind: "cover" },
      ],
      error: null,
    };
    await listMyProducts("u1", { status: null, page: 1 });
    expect(createSignedUrls).toHaveBeenCalledWith(["k/logo", "k/p2-kapak"], expect.any(Number));
  });

  it("imzalama istisna fırlatırsa liste çalışır, kapaklar yer tutucu olur", async () => {
    createSignedUrls.mockRejectedValue(new Error("storage down"));
    const r = await listMyProducts("u1", { status: null, page: 1 });
    if (!r.ok) throw new Error("ok bekleniyordu");
    expect(r.data.items.map((i) => i.cover_url)).toEqual([null, null]);
  });
});
