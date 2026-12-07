import { beforeEach, describe, expect, it, vi } from "vitest";

// Sunucu modülleri ve bağımlılıklar taklit edilir; veritabanına gidilmez, veriler sentetiktir.
vi.mock("server-only", () => ({}));

const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => revalidatePath(p) }));

const redirect = vi.fn((path: string) => {
  throw new Error(`REDIRECT:${path}`);
});
vi.mock("next/navigation", () => ({ redirect: (p: string) => redirect(p) }));

const requireUser = vi.fn();
vi.mock("@/lib/auth/session", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));

const requireProductOwner = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({
  requireProductOwner: (id: string) => requireProductOwner(id),
}));

/** RPC yanıtı. Silme tablolara dokunmaz: from() hiç çağrılmamalı. */
let rpcResponse: { data: string | null; error: unknown };
const rpc = vi.fn();
const from = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    schema: () => ({
      rpc: (name: string, args: unknown) => {
        rpc(name, args);
        return Promise.resolve(rpcResponse);
      },
      from: (table: string) => from(table),
    }),
  }),
}));

const { deleteDraftProduct } = await import("./delete-actions");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
// Mikro saniyeli, veritabanından geldiği gibi; değişmeden RPC'ye gitmeli.
const UPDATED_AT = "2026-12-05T10:00:00.123456+00:00";
// Fonksiyon başarıda silmeden sonraki yeni updated_at'i döner (divizyon-veri#22).
const NEW_UPDATED_AT = "2026-12-05T10:00:01.654321+00:00";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  rpcResponse = { data: NEW_UPDATED_AT, error: null };
  requireUser.mockResolvedValue({ id: "user-session" });
  requireProductOwner.mockResolvedValue(undefined);
});

describe("deleteDraftProduct", () => {
  it("Ürün Sahibi taslağı siler: fonksiyon çağrılır, liste yenilenir, bildirimle Ürünlerim'e gidilir (AC-1.1.4-03)", async () => {
    await expect(deleteDraftProduct(PRODUCT_ID, UPDATED_AT)).rejects.toThrow(
      "REDIRECT:/products?deleted=1",
    );
    expect(rpc).toHaveBeenCalledWith("delete_draft_product", {
      p_id: PRODUCT_ID,
      p_updated_at: UPDATED_AT,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/products");
  });

  it("tablolara doğrudan yazılmaz, tablo okunmaz bile (AC-1.1.4-05: kayıt yalnızca fonksiyonda)", async () => {
    await expect(deleteDraftProduct(PRODUCT_ID, UPDATED_AT)).rejects.toThrow("REDIRECT");
    expect(from).not.toHaveBeenCalled();
  });

  it("sıra: oturum, Ürün Sahibi yetkisi, sonra veritabanı (AC-1.1.4-01)", async () => {
    await expect(deleteDraftProduct(PRODUCT_ID, UPDATED_AT)).rejects.toThrow("REDIRECT");
    expect(requireUser).toHaveBeenCalledWith(`/products/${PRODUCT_ID}`);
    expect(requireProductOwner).toHaveBeenCalledWith(PRODUCT_ID);
    expect(requireUser.mock.invocationCallOrder[0]).toBeLessThan(
      requireProductOwner.mock.invocationCallOrder[0],
    );
    expect(requireProductOwner.mock.invocationCallOrder[0]).toBeLessThan(
      rpc.mock.invocationCallOrder[0],
    );
  });

  it("yetki kontrolü düşerse veritabanına gidilmez (AC-1.1.4-01)", async () => {
    requireProductOwner.mockRejectedValue(new Error("Ürün Sahibi değilsiniz."));
    await expect(deleteDraftProduct(PRODUCT_ID, UPDATED_AT)).rejects.toThrow("Ürün Sahibi");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("geçersiz ürün kimliğinde oturum, yetki ve veritabanı çağrılmaz", async () => {
    const state = await deleteDraftProduct("abc", UPDATED_AT);
    expect(state.error).toBe("İstek geçersiz. Sayfayı yenileyip tekrar deneyin.");
    expect(requireUser).not.toHaveBeenCalled();
    expect(requireProductOwner).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each(["", "yarın", "2026-12-05", "2026-13-45T10:00:00+00:00"])(
    "geçersiz beklenen updated_at (%j) fonksiyona gitmez",
    async (value) => {
      const state = await deleteDraftProduct(PRODUCT_ID, value);
      expect(state.error).toBe("İstek geçersiz. Sayfayı yenileyip tekrar deneyin.");
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it("fonksiyon null dönerse (çakışma ya da yetkisizlik) tek mesaj gösterilir, yönlendirme olmaz", async () => {
    rpcResponse = { data: null, error: null };
    const state = await deleteDraftProduct(PRODUCT_ID, UPDATED_AT);
    expect(state.error).toBe(
      "Ürün başka bir oturumda değişmiş olabilir ya da silme yetkiniz yok. Sayfayı yenileyip tekrar deneyin.",
    );
    expect(redirect).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("yetki hatası (42501) aynı tek mesaja çevrilir", async () => {
    rpcResponse = { data: null, error: { code: "42501", message: "permission denied" } };
    const state = await deleteDraftProduct(PRODUCT_ID, UPDATED_AT);
    expect(state.error).toMatch(/silme yetkiniz yok/);
    expect(redirect).not.toHaveBeenCalled();
  });

  it("diğer hatalarda iç metin gösterilmez, kullanıcı bilgilendirilir", async () => {
    rpcResponse = { data: null, error: { code: "XX000", message: "iç hata ayrıntısı" } };
    const state = await deleteDraftProduct(PRODUCT_ID, UPDATED_AT);
    expect(state.error).toBe("Ürün şu an silinemedi. Lütfen tekrar deneyin.");
    expect(state.error).not.toContain("iç hata");
    expect(redirect).not.toHaveBeenCalled();
  });
});
