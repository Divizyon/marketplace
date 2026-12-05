import { describe, expect, it } from "vitest";
import {
  canUploadImages,
  checkCoverCrop,
  checkFileBeforeUpload,
  formatMegabytes,
  IMAGE_MESSAGES,
  isLargeEnoughForCover,
  MAX_IMAGE_BYTES,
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
  it("görselin içindeki, 16:9 ve en az 1280×720 alanı kabul eder", () => {
    expect(checkCoverCrop({ x: 0, y: 0, width: 1920, height: 1080 }, FULL_HD)).toBeNull();
    expect(checkCoverCrop({ x: 640, y: 360, width: 1280, height: 720 }, FULL_HD)).toBeNull();
  });

  it("yuvarlamadan gelen 1 piksellik oran sapmasını kabul eder", () => {
    expect(checkCoverCrop({ x: 0, y: 0, width: 1281, height: 720 }, FULL_HD)).toBeNull();
  });

  it("16:9 olmayan alanı reddeder", () => {
    expect(checkCoverCrop({ x: 0, y: 0, width: 1440, height: 1080 }, FULL_HD)).toBe(
      IMAGE_MESSAGES.coverAspect,
    );
  });

  it("1280×720'den küçük alanı reddeder (düşük çözünürlük)", () => {
    expect(checkCoverCrop({ x: 0, y: 0, width: 1279, height: 719 }, FULL_HD)).toBe(
      IMAGE_MESSAGES.coverTooSmall,
    );
  });

  it("görselin dışına taşan, negatif ya da kesirli alanı reddeder", () => {
    const outside = IMAGE_MESSAGES.cropOutside;
    expect(checkCoverCrop({ x: 1, y: 0, width: 1920, height: 1080 }, FULL_HD)).toBe(outside);
    expect(checkCoverCrop({ x: 0, y: 1, width: 1920, height: 1080 }, FULL_HD)).toBe(outside);
    expect(checkCoverCrop({ x: -1, y: 0, width: 1280, height: 720 }, FULL_HD)).toBe(outside);
    expect(checkCoverCrop({ x: 0.5, y: 0, width: 1280, height: 720 }, FULL_HD)).toBe(outside);
    expect(checkCoverCrop({ x: 0, y: 0, width: 0, height: 0 }, FULL_HD)).toBe(outside);
  });
});

describe("isLargeEnoughForCover", () => {
  it("içine 1280×720'lik 16:9 alan sığan görsel yeterlidir", () => {
    expect(isLargeEnoughForCover({ width: 1280, height: 720 })).toBe(true);
    expect(isLargeEnoughForCover({ width: 1280, height: 2000 })).toBe(true); // dikey ama geniş yeterli
  });

  it("bir kenarı yetmeyen görsel yetersizdir", () => {
    expect(isLargeEnoughForCover({ width: 1279, height: 2000 })).toBe(false);
    expect(isLargeEnoughForCover({ width: 4000, height: 719 })).toBe(false);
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
