import { describe, expect, it } from "vitest";
import {
  canUploadImages,
  checkCoverCrop,
  checkFileBeforeUpload,
  checkImagesComplete,
  checkLogoCrop,
  formatMegabytes,
  IMAGE_MESSAGES,
  isLargeEnoughForCover,
  MAX_IMAGE_BYTES,
  moveItem,
} from "./image-rules";

const FULL_HD = { width: 1920, height: 1080 };

describe("checkFileBeforeUpload (AC-1.2.1-03)", () => {
  it("JPEG, PNG ve WebP'yi sınır içinde kabul eder", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) {
      expect(checkFileBeforeUpload({ type, size: MAX_IMAGE_BYTES })).toBeNull();
    }
  });

  it("diğer türleri reddeder", () => {
    for (const type of ["image/gif", "image/svg+xml", "application/pdf", ""]) {
      expect(checkFileBeforeUpload({ type, size: 10 })).toBe(IMAGE_MESSAGES.invalidType);
    }
  });

  it("4 MB'tan büyük dosyayı reddeder (Tech Lead kararı, 5 Ara)", () => {
    expect(MAX_IMAGE_BYTES).toBe(4 * 1024 * 1024);
    expect(checkFileBeforeUpload({ type: "image/png", size: MAX_IMAGE_BYTES + 1 })).toBe(
      IMAGE_MESSAGES.tooLarge,
    );
    expect(IMAGE_MESSAGES.tooLarge).toContain("4 MB");
  });
});

describe("checkCoverCrop (AC-1.2.1-02)", () => {
  it("görselin içindeki, 3:1 ve en az 1500×500 alanı kabul eder", () => {
    expect(checkCoverCrop({ x: 0, y: 0, width: 1920, height: 640 }, FULL_HD)).toBeNull();
    expect(checkCoverCrop({ x: 210, y: 220, width: 1500, height: 500 }, FULL_HD)).toBeNull();
  });

  it("yuvarlamadan gelen 1 piksellik oran sapmasını kabul eder", () => {
    expect(checkCoverCrop({ x: 0, y: 0, width: 1501, height: 500 }, FULL_HD)).toBeNull();
  });

  it("3:1 olmayan alanı reddeder", () => {
    expect(checkCoverCrop({ x: 0, y: 0, width: 1440, height: 1080 }, FULL_HD)).toBe(
      IMAGE_MESSAGES.coverAspect,
    );
  });

  it("1500×500'den küçük alanı reddeder (düşük çözünürlük)", () => {
    expect(checkCoverCrop({ x: 0, y: 0, width: 1499, height: 499 }, FULL_HD)).toBe(
      IMAGE_MESSAGES.coverTooSmall,
    );
  });

  it("görselin dışına taşan, negatif ya da kesirli alanı reddeder", () => {
    const outside = IMAGE_MESSAGES.cropOutside;
    expect(checkCoverCrop({ x: 1, y: 0, width: 1920, height: 640 }, FULL_HD)).toBe(outside);
    expect(checkCoverCrop({ x: 0, y: 441, width: 1920, height: 640 }, FULL_HD)).toBe(outside);
    expect(checkCoverCrop({ x: -1, y: 0, width: 1500, height: 500 }, FULL_HD)).toBe(outside);
    expect(checkCoverCrop({ x: 0.5, y: 0, width: 1500, height: 500 }, FULL_HD)).toBe(outside);
    expect(checkCoverCrop({ x: 0, y: 0, width: 0, height: 0 }, FULL_HD)).toBe(outside);
  });
});

describe("isLargeEnoughForCover", () => {
  it("içine 1500×500'lük 3:1 alan sığan görsel yeterlidir", () => {
    expect(isLargeEnoughForCover({ width: 1500, height: 500 })).toBe(true);
    expect(isLargeEnoughForCover({ width: 1500, height: 2000 })).toBe(true); // dikey ama geniş yeterli
  });

  it("bir kenarı yetmeyen görsel yetersizdir", () => {
    expect(isLargeEnoughForCover({ width: 1499, height: 2000 })).toBe(false);
    expect(isLargeEnoughForCover({ width: 4000, height: 499 })).toBe(false);
  });
});

describe("canUploadImages (Tech Lead kararı, 5 Ara)", () => {
  it("yalnızca Taslak ve Yayından Kaldırıldı üründe yükleme açıktır", () => {
    expect(canUploadImages("draft")).toBe(true);
    expect(canUploadImages("unpublished")).toBe(true);
    expect(canUploadImages("published")).toBe(false);
    expect(canUploadImages("pending_review")).toBe(false);
    expect(canUploadImages("archived")).toBe(false);
  });
});

describe("formatMegabytes", () => {
  it("tam ve kesirli değerleri Türkçe biçimde yazar", () => {
    expect(formatMegabytes(4 * 1024 * 1024)).toBe("4 MB");
    expect(formatMegabytes(4.5 * 1024 * 1024)).toBe("4,5 MB");
  });
});

describe("checkImagesComplete (AC-1.2.1-01, AC-1.2.1-05)", () => {
  const cover = { kind: "cover" };
  const gallery = { kind: "gallery" };

  it("kapak ve en az 2 galeri görseli varsa eksik yoktur", () => {
    expect(checkImagesComplete([cover, gallery, gallery])).toEqual([]);
  });

  it("kapak yoksa ve galeri 2'nin altındaysa ikisini de söyler", () => {
    expect(checkImagesComplete([gallery])).toEqual([
      IMAGE_MESSAGES.coverMissing,
      "En az 2 galeri görseli ekleyin (1 eksik).",
    ]);
    expect(checkImagesComplete([])).toHaveLength(2);
  });
});

describe("moveItem", () => {
  it("öğeyi bir adım öne ya da geriye taşır", () => {
    expect(moveItem(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    expect(moveItem(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
  });

  it("sınırda diziyi değiştirmez", () => {
    expect(moveItem(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });
});

describe("checkLogoCrop (T-156)", () => {
  it("kare ve en az 256×256 alanı kabul eder", () => {
    expect(checkLogoCrop({ x: 0, y: 0, width: 256, height: 256 }, FULL_HD)).toBeNull();
    expect(checkLogoCrop({ x: 0, y: 0, width: 1080, height: 1080 }, FULL_HD)).toBeNull();
  });

  it("kare olmayan ya da küçük alanı reddeder", () => {
    expect(checkLogoCrop({ x: 0, y: 0, width: 512, height: 256 }, FULL_HD)).toBe(
      IMAGE_MESSAGES.logoAspect,
    );
    expect(checkLogoCrop({ x: 0, y: 0, width: 200, height: 200 }, FULL_HD)).toBe(
      IMAGE_MESSAGES.logoTooSmall,
    );
  });
});
