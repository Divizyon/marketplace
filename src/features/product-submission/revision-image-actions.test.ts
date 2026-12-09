import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RevisionImage } from "@/shared/revision/revision-fields";

// Sunucu modülleri taklit edilir; veritabanına gidilmez, veriler sentetiktir.
vi.mock("server-only", () => ({}));

const requireUser = vi.fn();
vi.mock("@/lib/auth/session", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));

const requireProductMember = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({
  requireProductMember: (id: string) => requireProductMember(id),
}));

const SUPABASE = { marker: "server-client" };
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => SUPABASE }));

const toRevisionImageViews = vi.fn(async (_s: unknown, images: RevisionImage[]) =>
  images.map((i) => ({ id: i.storage_key, kind: i.kind, position: i.position, url: null })),
);
vi.mock("./image-queries", () => ({
  toRevisionImageViews: (s: unknown, i: RevisionImage[]) => toRevisionImageViews(s, i),
}));

const loadRevisionImageContext = vi.fn();
const saveRevisionImageList = vi.fn();
vi.mock("./revision-image-save", () => ({
  loadRevisionImageContext: (...a: unknown[]) => loadRevisionImageContext(...a),
  saveRevisionImageList: (...a: unknown[]) => saveRevisionImageList(...a),
}));

const { removeRevisionImageAction, reorderRevisionGalleryAction } =
  await import("./revision-image-actions");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const OTHER_ID = "00000000-0000-4000-8000-000000000099";
const V1 = "2026-12-09T10:00:00.000000+00:00";
const V2 = "2026-12-09T10:01:00.000000+00:00";
const key = (n: number, product = PRODUCT_ID) =>
  `${product}/00000000-0000-4000-8000-${String(n).padStart(12, "0")}.webp`;
const COVER: RevisionImage = { storage_key: key(1), kind: "cover", position: 0 };
const shot = (n: number, position: number): RevisionImage => ({
  storage_key: key(n),
  kind: "gallery",
  position,
});
const LIST = [COVER, shot(2, 1), shot(3, 2)];
const REVISION = { id: "rev-1", updated_at: V2, hasChanges: true };

beforeEach(() => {
  vi.clearAllMocks();
  loadRevisionImageContext.mockResolvedValue({ ok: true, data: { images: LIST } });
  saveRevisionImageList.mockResolvedValue({ ok: true, revision: REVISION });
});

describe("removeRevisionImageAction", () => {
  it("oturum ve üyelik denetlenir, dosya önerilen listeden çıkarılıp kaydedilir", async () => {
    const result = await removeRevisionImageAction(PRODUCT_ID, V1, key(2));

    expect(requireUser).toHaveBeenCalledWith(`/products/${PRODUCT_ID}`);
    expect(requireProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(loadRevisionImageContext).toHaveBeenCalledWith(PRODUCT_ID, V1);
    expect(saveRevisionImageList.mock.calls[0][2]).toEqual([COVER, shot(3, 1)]);
    expect(result).toEqual({
      ok: true,
      revision: REVISION,
      images: [
        { id: key(1), kind: "cover", position: 0, url: null },
        { id: key(3), kind: "gallery", position: 1, url: null },
      ],
    });
  });

  it("geçersiz kimlik, sürüm ya da başka ürünün dosyası yetki sorulmadan reddedilir", async () => {
    const cases: [string, string | null, string][] = [
      ["x", V1, key(2)],
      [PRODUCT_ID, "dün", key(2)],
      [PRODUCT_ID, V1, key(2, OTHER_ID)],
    ];
    for (const [productId, version, storageKey] of cases) {
      const result = await removeRevisionImageAction(productId, version, storageKey);
      expect(result.ok).toBe(false);
    }
    expect(requireProductMember).not.toHaveBeenCalled();
    expect(saveRevisionImageList).not.toHaveBeenCalled();
  });

  it("bağlam hatası (kilit, çakışma) ve kayıt hatası mesaj olarak döner, sürüm dönmez", async () => {
    loadRevisionImageContext.mockResolvedValueOnce({ ok: false, status: 409, error: "kilitli" });
    await expect(removeRevisionImageAction(PRODUCT_ID, V1, key(2))).resolves.toEqual({
      ok: false,
      error: "kilitli",
    });

    saveRevisionImageList.mockResolvedValueOnce({ ok: false, status: 409, error: "çakışma" });
    await expect(removeRevisionImageAction(PRODUCT_ID, V1, key(2))).resolves.toEqual({
      ok: false,
      error: "çakışma",
    });
  });
});

describe("reorderRevisionGalleryAction", () => {
  it("galeri sırasını önerilen listeye yazar (ilk kayıtta sürüm null)", async () => {
    const result = await reorderRevisionGalleryAction(PRODUCT_ID, null, [key(3), key(2)]);
    expect(loadRevisionImageContext).toHaveBeenCalledWith(PRODUCT_ID, null);
    expect(saveRevisionImageList.mock.calls[0][2]).toEqual([COVER, shot(3, 1), shot(2, 2)]);
    expect(result.ok).toBe(true);
  });

  it("galeri kümesi değiştiyse kaydetmez, yenileme mesajı döner", async () => {
    const result = await reorderRevisionGalleryAction(PRODUCT_ID, V1, [key(3), key(4)]);
    expect(result).toEqual({ ok: false, error: expect.stringContaining("başka bir oturumda") });
    expect(saveRevisionImageList).not.toHaveBeenCalled();
  });

  it("geçersiz dizi reddedilir", async () => {
    const result = await reorderRevisionGalleryAction(PRODUCT_ID, V1, "x");
    expect(result.ok).toBe(false);
    expect(requireProductMember).not.toHaveBeenCalled();
  });
});
