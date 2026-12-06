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
let galleryResult: { data: { id: string }[] | null; error: DbError };
let updateResult: (id: string) => { data: { id: string }[] | null; error: DbError };
const deleted = vi.fn();
const updated = vi.fn();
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
          select: () => chain(() => galleryResult),
          delete: () =>
            chain((filters) => {
              deleted(filters);
              return deleteResult;
            }),
          update: (values: unknown) =>
            chain((filters) => {
              updated(values, filters);
              return updateResult(filters.id as string);
            }),
        };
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
  galleryResult = { data: [{ id: IMG(1) }, { id: IMG(2) }, { id: IMG(3) }], error: null };
  updateResult = (id) => ({ data: [{ id }], error: null });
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
  it("sıraları 1'den ardışık yazar", async () => {
    const result = await reorderGallery(PRODUCT_ID, [IMG(3), IMG(1), IMG(2)]);
    expect(result).toEqual({ ok: true });
    expect(updated).toHaveBeenCalledTimes(3);
    expect(updated).toHaveBeenCalledWith(
      { position: 1 },
      { id: IMG(3), product_id: PRODUCT_ID, kind: "gallery" },
    );
    expect(updated).toHaveBeenCalledWith(
      { position: 3 },
      { id: IMG(2), product_id: PRODUCT_ID, kind: "gallery" },
    );
  });

  it("geçersiz diziyi oturuma gitmeden reddeder", async () => {
    expect((await reorderGallery(PRODUCT_ID, [IMG(1), IMG(1)])).ok).toBe(false);
    expect((await reorderGallery(PRODUCT_ID, "x")).ok).toBe(false);
    expect(requireUser).not.toHaveBeenCalled();
  });

  it("galeri başka oturumda değiştiyse (farklı küme) yazmaz", async () => {
    const result = await reorderGallery(PRODUCT_ID, [IMG(1), IMG(2)]);
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/başka bir oturumda/) });
    expect(updated).not.toHaveBeenCalled();
  });

  it("yayındaki üründe yazmaz", async () => {
    productResult = { data: { status: "published" }, error: null };
    expect((await reorderGallery(PRODUCT_ID, [IMG(1), IMG(2), IMG(3)])).ok).toBe(false);
    expect(updated).not.toHaveBeenCalled();
  });

  it("bir satır güncellenmezse çakışma bildirir", async () => {
    updateResult = (id) => ({ data: id === IMG(2) ? [] : [{ id }], error: null });
    const result = await reorderGallery(PRODUCT_ID, [IMG(1), IMG(2), IMG(3)]);
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/başka bir oturumda/) });
  });
});
