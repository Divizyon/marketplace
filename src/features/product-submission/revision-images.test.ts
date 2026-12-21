import { isRevisionStorageKey, parseRevisionImages } from "@/shared/revision/revision-image-schema";
import { describe, expect, it } from "vitest";
import { IMAGE_MESSAGES } from "./image-rules";
import {
  addRevisionImage,
  changedFieldsOf,
  currentRevisionImages,
  parseRevisionGalleryOrder,
  removeRevisionImage,
  reorderRevisionGallery,
  withRevisionImages,
} from "./revision-images";
import type { RevisionImage } from "@/shared/revision/revision-fields";

// Sentetik kimlikler.
const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const OTHER_ID = "00000000-0000-4000-8000-000000000099";
const key = (n: number, ext = "webp", product = PRODUCT_ID) =>
  `${product}/00000000-0000-4000-8000-${String(n).padStart(12, "0")}.${ext}`;
const cover = (n = 1): RevisionImage => ({ storage_key: key(n), kind: "cover", position: 0 });
const shot = (n: number, position: number): RevisionImage => ({
  storage_key: key(n),
  kind: "gallery",
  position,
});

describe("isRevisionStorageKey", () => {
  it("<product_id>/<uuid>.<jpg|jpeg|png|webp> biçimini ve ürün klasörünü denetler", () => {
    for (const ext of ["jpg", "jpeg", "png", "webp"]) {
      expect(isRevisionStorageKey(key(1, ext), PRODUCT_ID)).toBe(true);
    }
    expect(isRevisionStorageKey(key(1, "gif"), PRODUCT_ID)).toBe(false);
    expect(isRevisionStorageKey(key(1, "webp", OTHER_ID), PRODUCT_ID)).toBe(false);
    expect(isRevisionStorageKey(`../${key(1)}`, PRODUCT_ID)).toBe(false);
    expect(isRevisionStorageKey(42)).toBe(false);
  });
});

describe("parseRevisionImages", () => {
  it("geçerli tam ve eksik listeyi ([] dahil) kabul eder", () => {
    expect(parseRevisionImages([cover(), shot(2, 1), shot(3, 2)], PRODUCT_ID)).toEqual([
      cover(),
      shot(2, 1),
      shot(3, 2),
    ]);
    expect(parseRevisionImages([], PRODUCT_ID)).toEqual([]);
    expect(parseRevisionImages([shot(2, 4)], PRODUCT_ID)).toEqual([shot(2, 4)]);
  });

  it.each([
    ["null", null],
    ["nesne", {}],
    ["fazla alan (id, url)", [{ ...cover(), url: "https://x" }]],
    ["eksik alan", [{ storage_key: key(1), kind: "cover" }]],
    ["bilinmeyen tür", [{ storage_key: key(1), kind: "icon", position: 0 }]],
    ["kapak sırası 0 değil", [{ ...cover(), position: 1 }]],
    ["ondalık sıra", [shot(2, 1.5)]],
    ["negatif sıra", [shot(2, -1)]],
    ["çok büyük sıra", [shot(2, 32768)]],
    ["iki kapak", [cover(1), cover(2)]],
    ["aynı dosya iki kez", [shot(2, 1), shot(2, 2)]],
    ["aynı galeri sırası", [shot(2, 1), shot(3, 1)]],
    ["dokuz galeri", Array.from({ length: 9 }, (_, i) => shot(i + 2, i + 1))],
    ["başka ürünün klasörü", [{ ...cover(), storage_key: key(1, "webp", OTHER_ID) }]],
  ])("geçersiz: %s", (_label, value) => {
    expect(parseRevisionImages(value, PRODUCT_ID)).toBeNull();
  });
});

describe("currentRevisionImages", () => {
  const live = [cover(), shot(2, 1), shot(3, 2)];
  it("taslakta images varsa onu, yoksa yayındakini döner", () => {
    expect(currentRevisionImages(live, null)).toEqual(live);
    expect(currentRevisionImages(live, { name: "x" })).toEqual(live);
    expect(currentRevisionImages(live, { images: [] })).toEqual([]);
  });
});

describe("withRevisionImages", () => {
  const live = [cover(), shot(2, 1), shot(3, 2)];

  it("görsel dışı anahtarları korur, images'ı kanonik listeyle yazar", () => {
    const result = withRevisionImages({ name: "Yeni" }, live, [cover(), shot(3, 4), shot(2, 8)]);
    expect(result.changes).toEqual({ name: "Yeni", images: [cover(), shot(3, 1), shot(2, 2)] });
    expect(result.changed_fields).toEqual(["name", "images"]);
  });

  it("liste yayındakiyle aynıya dönerse images çıkarılır", () => {
    const result = withRevisionImages({ name: "Yeni", images: [] }, live, live);
    expect(result.changes).toEqual({ name: "Yeni" });
    expect(result.changed_fields).toEqual(["name"]);
  });

  it("eksik liste (kapaksız) taslakta yazılabilir", () => {
    const result = withRevisionImages({}, live, [shot(2, 1)]);
    expect(result.changes.images).toEqual([shot(2, 1)]);
  });
});

describe("changedFieldsOf", () => {
  it("DB sırası: ürün alanları, images en sonda", () => {
    expect(changedFieldsOf({ images: [], technologies: [], name: "a" })).toEqual([
      "name",
      "technologies",
      "images",
    ]);
  });
});

describe("addRevisionImage / removeRevisionImage / reorderRevisionGallery", () => {
  it("kapak yoksa kapak, galeride sona eklenir", () => {
    expect(addRevisionImage([shot(2, 1)], "cover", key(9))).toEqual({
      ok: true,
      images: [{ storage_key: key(9), kind: "cover", position: 0 }, shot(2, 1)],
    });
    expect(addRevisionImage([cover(), shot(2, 3)], "gallery", key(9))).toEqual({
      ok: true,
      images: [cover(), shot(2, 1), { storage_key: key(9), kind: "gallery", position: 2 }],
    });
  });

  it("kapak varsa ya da galeri doluysa eklemez", () => {
    expect(addRevisionImage([cover()], "cover", key(9))).toEqual({
      ok: false,
      error: IMAGE_MESSAGES.coverExists,
    });
    const full = Array.from({ length: 8 }, (_, i) => shot(i + 2, i + 1));
    expect(addRevisionImage(full, "gallery", key(20))).toEqual({
      ok: false,
      error: IMAGE_MESSAGES.galleryFull,
    });
  });

  it("çıkarma galeriyi yeniden numaralar; olmayan dosya listeyi değiştirmez", () => {
    const list = [cover(), shot(2, 1), shot(3, 2), shot(4, 3)];
    expect(removeRevisionImage(list, key(3))).toEqual([cover(), shot(2, 1), shot(4, 2)]);
    expect(removeRevisionImage(list, key(1))).toEqual([shot(2, 1), shot(3, 2), shot(4, 3)]);
    expect(removeRevisionImage(list, key(99))).toEqual(list);
  });

  it("sıra: aynı küme uygulanır, farklı küme null", () => {
    const list = [cover(), shot(2, 1), shot(3, 2)];
    expect(reorderRevisionGallery(list, [key(3), key(2)])).toEqual([
      cover(),
      shot(3, 1),
      shot(2, 2),
    ]);
    expect(reorderRevisionGallery(list, [key(3)])).toBeNull();
    expect(reorderRevisionGallery(list, [key(3), key(9)])).toBeNull();
    expect(reorderRevisionGallery(list, [key(3), key(3)])).toBeNull();
  });
});

describe("parseRevisionGalleryOrder", () => {
  it("1–8 geçerli ve tekrarsız yol", () => {
    expect(parseRevisionGalleryOrder([key(2), key(3)], PRODUCT_ID)).toEqual([key(2), key(3)]);
    expect(parseRevisionGalleryOrder([], PRODUCT_ID)).toBeNull();
    expect(parseRevisionGalleryOrder([key(2), key(2)], PRODUCT_ID)).toBeNull();
    expect(parseRevisionGalleryOrder([key(2, "webp", OTHER_ID)], PRODUCT_ID)).toBeNull();
    expect(parseRevisionGalleryOrder("x", PRODUCT_ID)).toBeNull();
  });
});

describe("ürün logosu (T-156)", () => {
  const logo = (n = 30): RevisionImage => ({ storage_key: key(n), kind: "logo", position: 0 });
  const full = [cover(), ...Array.from({ length: 8 }, (_, i) => shot(i + 2, i + 1))];

  it("logo isteğe bağlıdır, 9 görsel sınırına sayılmaz", () => {
    expect(parseRevisionImages([...full, logo()], PRODUCT_ID)).toEqual([...full, logo()]);
    expect(parseRevisionImages([logo(), logo(31)], PRODUCT_ID)).toBeNull();
    expect(parseRevisionImages([{ ...logo(), position: 1 }], PRODUCT_ID)).toBeNull();
    expect(parseRevisionImages([...full, shot(20, 9), logo()], PRODUCT_ID)).toBeNull();
  });

  it("logo eklenir, ikinci logo reddedilir; sıra ve çıkarma logoyu korur", () => {
    expect(addRevisionImage([cover()], "logo", key(30))).toEqual({
      ok: true,
      images: [cover(), logo()],
    });
    expect(addRevisionImage([logo()], "logo", key(31))).toEqual({
      ok: false,
      error: IMAGE_MESSAGES.logoExists,
    });
    const list = [cover(), shot(2, 1), shot(3, 2), logo()];
    expect(reorderRevisionGallery(list, [key(3), key(2)])).toEqual([
      cover(),
      shot(3, 1),
      shot(2, 2),
      logo(),
    ]);
    expect(removeRevisionImage(list, key(2))).toEqual([cover(), shot(3, 1), logo()]);
  });
});
