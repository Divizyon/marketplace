// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

// Sunucu modülleri taklit edilir; veritabanına ve Storage'a gidilmez, veriler sentetiktir.
const requireUser = vi.fn();
vi.mock("@/lib/auth/session", () => ({ requireUser: (p: string) => requireUser(p) }));

const requireProductMember = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({
  requireProductMember: (id: string) => requireProductMember(id),
}));

type DbError = { code?: string; message: string } | null;
let productResult: { data: { status: string } | null; error: DbError };
let deleteResult: { data: { storage_key: string }[] | null; error: DbError };
let rpcResult: { data: boolean | null; error: DbError };
const deleted = vi.fn();
const rpc = vi.fn();
const removed = vi.fn();
let removeResult: { data: unknown; error: DbError };

/** Sorgu zinciri: `.eq(...)` çağrıları biriktirilir, `await` ile sonuç döner. */
function chain<T>(result: (filters: Record<string, unknown>) => T) {
  const filters: Record<string, unknown> = {};
  const builder = {
    eq(column: string, value: unknown) {
      filters[column] = value;
      return builder;
    },
    select: () => builder,
    maybeSingle: async () => result(filters),
    then: (resolve: (v: T) => unknown) => resolve(result(filters)),
  };
  return builder;
}

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    schema: () => ({
      from: (table: string) => {
        if (table === "products") return { select: () => chain(() => productResult) };
        return {
          delete: () =>
            chain((filters) => {
              deleted(filters);
              return deleteResult;
            }),
        };
      },
      rpc: async (name: string, args: unknown) => {
        rpc(name, args);
        return rpcResult;
      },
    }),
    storage: {
      from: () => ({
        remove: async (keys: string[]) => {
          removed(keys);
          return removeResult;
        },
      }),
    },
  }),
}));

const listProductImages = vi.fn();
vi.mock("./image-queries", () => ({
  listProductImages: (id: string) => listProductImages(id),
}));

const { deleteProductImage, reorderGallery } = await import("./image-actions");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const IMG = (n: number) => `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireUser.mockResolvedValue({ id: "user-1" });
  requireProductMember.mockResolvedValue(undefined);
  productResult = { data: { status: "draft" }, error: null };
  deleteResult = { data: [{ storage_key: `${PRODUCT_ID}/a.png` }], error: null };
  rpcResult = { data: true, error: null };
  listProductImages.mockResolvedValue({ ok: true, data: [] });
  removeResult = { data: [], error: null };
});

describe("deleteProductImage (AC-1.2.1-05)", () => {
  it("önce satırı, sonra Storage dosyasını siler", async () => {
    const result = await deleteProductImage(PRODUCT_ID, IMG(1));
    expect(result).toEqual({ ok: true });
    expect(requireUser).toHaveBeenCalledWith(`/products/${PRODUCT_ID}`);
    expect(requireProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(deleted).toHaveBeenCalledWith({ id: IMG(1), product_id: PRODUCT_ID });
    expect(removed).toHaveBeenCalledWith([`${PRODUCT_ID}/a.png`]);
    expect(deleted.mock.invocationCallOrder[0]).toBeLessThan(removed.mock.invocationCallOrder[0]);
  });

  it("geçersiz kimlikte oturuma ve veritabanına gitmez", async () => {
    const result = await deleteProductImage(PRODUCT_ID, "x");
    expect(result.ok).toBe(false);
    expect(requireUser).not.toHaveBeenCalled();
    expect(deleted).not.toHaveBeenCalled();
  });

  it("üye değilse yetki hatası fırlar, silinmez", async () => {
    requireProductMember.mockRejectedValue(new Error("forbidden"));
    await expect(deleteProductImage(PRODUCT_ID, IMG(1))).rejects.toThrow("forbidden");
    expect(deleted).not.toHaveBeenCalled();
  });

  it.each(["pending_review", "published", "archived"])("%s üründe silmez", async (status) => {
    productResult = { data: { status }, error: null };
    const result = await deleteProductImage(PRODUCT_ID, IMG(1));
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/değiştirilemez/) });
    expect(deleted).not.toHaveBeenCalled();
  });

  it("Yayından Kaldırıldı üründe siler", async () => {
    productResult = { data: { status: "unpublished" }, error: null };
    expect(await deleteProductImage(PRODUCT_ID, IMG(1))).toEqual({ ok: true });
  });

  it("silinmiş ya da bulunmayan üründe 'Ürün bulunamadı' döner", async () => {
    productResult = { data: null, error: null };
    expect(await deleteProductImage(PRODUCT_ID, IMG(1))).toEqual({
      ok: false,
      error: "Ürün bulunamadı.",
    });
  });

  it("görsel zaten silinmişse (mükerrer tıklama) başarı döner, Storage'a gitmez", async () => {
    deleteResult = { data: [], error: null };
    expect(await deleteProductImage(PRODUCT_ID, IMG(1))).toEqual({ ok: true });
    expect(removed).not.toHaveBeenCalled();
  });

  it("satır silinemezse hata döner, dosyaya dokunmaz", async () => {
    deleteResult = { data: null, error: { code: "XX000", message: "boom" } };
    const result = await deleteProductImage(PRODUCT_ID, IMG(1));
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/silinemedi/) });
    expect(removed).not.toHaveBeenCalled();
  });

  it("dosya silinemezse satır silinmiş kalır, hata kaydedilir ve başarı döner", async () => {
    removeResult = { data: null, error: { message: "storage down" } };
    expect(await deleteProductImage(PRODUCT_ID, IMG(1))).toEqual({ ok: true });
    expect(console.error).toHaveBeenCalled();
  });
});

describe("reorderGallery (AC-1.2.1-05)", () => {
  it("sırayı reorder_product_images ile tek çağrıda kaydeder; true başarıdır", async () => {
    const result = await reorderGallery(PRODUCT_ID, [IMG(3), IMG(1), IMG(2)]);
    expect(result).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("reorder_product_images", {
      p_product_id: PRODUCT_ID,
      p_ordered_ids: [IMG(3), IMG(1), IMG(2)],
    });
    expect(listProductImages).not.toHaveBeenCalled();
  });

  it("geçersiz diziyi oturuma gitmeden reddeder", async () => {
    expect((await reorderGallery(PRODUCT_ID, [IMG(1), IMG(1)])).ok).toBe(false);
    expect((await reorderGallery(PRODUCT_ID, "x")).ok).toBe(false);
    expect(requireUser).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("null gelirse güncel galeriyi okur ve tekrar deneme mesajıyla döndürür", async () => {
    rpcResult = { data: null, error: null };
    const fresh = [{ id: IMG(1), kind: "gallery", position: 1, url: "https://imza.test/1" }];
    listProductImages.mockResolvedValue({ ok: true, data: fresh });
    const result = await reorderGallery(PRODUCT_ID, [IMG(1), IMG(2)]);
    expect(listProductImages).toHaveBeenCalledWith(PRODUCT_ID);
    expect(result).toEqual({
      ok: false,
      error: expect.stringMatching(/başka bir oturumda.*tekrar deneyin/),
      images: fresh,
    });
  });

  it("null gelir ve galeri okunamazsa sayfayı yenileme mesajı döner", async () => {
    rpcResult = { data: null, error: null };
    listProductImages.mockResolvedValue({ ok: false, error: "x" });
    const result = await reorderGallery(PRODUCT_ID, [IMG(1), IMG(2)]);
    expect(result).toEqual({ ok: false, error: expect.stringMatching(/Sayfayı yenileyip/) });
  });

  it("yayındaki üründe çağırmaz", async () => {
    productResult = { data: { status: "published" }, error: null };
    expect((await reorderGallery(PRODUCT_ID, [IMG(1), IMG(2), IMG(3)])).ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("veritabanı hatasında genel mesaj döner, hata kaydedilir", async () => {
    rpcResult = { data: null, error: { code: "42501", message: "yetki" } };
    const result = await reorderGallery(PRODUCT_ID, [IMG(1), IMG(2)]);
    expect(result).toEqual({ ok: false, error: expect.stringMatching(/kaydedilemedi/) });
    expect(listProductImages).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalled();
  });
});
