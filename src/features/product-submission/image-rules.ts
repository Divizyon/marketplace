import type { ProductStatus } from "@/shared/product-status";
import type { CropArea, ImageSize } from "./image-types";

/**
 * Görsel kuralları (US-1.2.1 · AC-1.2.1-01…04, ADR v8 §4.3, docs/kararlar.md · B-14). Saf modül:
 * istemci (yükleme öncesi kontrol, kural metinleri) ve sunucu (asıl denetim) aynı sabitleri kullanır.
 */

/** Özel bucket (divizyon-veri · 20261208190100_marketplace_medya_bucket.sql). Ad yalnızca burada. */
export const IMAGE_BUCKET = "marketplace-product-images";

/**
 * Dosya başına üst sınır: 4 MB (Tech Lead, 5 Ara). Vercel'in istek gövdesi sınırı 4,5 MB; FormData
 * gövdeyi biraz büyüttüğü için pay bırakıldı.
 * shortcut: AC-1.2.1-03 ve ADR v8 §4.3 5 MB diyor; PO teyidi bekleniyor. Karar değişirse yalnızca bu sabit değişir.
 */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

/** Kabul edilen türler (AC-1.2.1-03). Sunucu dosya uzantısına ya da MIME başlığına değil içeriğe bakar. */
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Kapak: 16:9 ve en az 1280×720 (AC-1.2.1-02). */
export const COVER_ASPECT = { width: 16, height: 9 } as const;
export const COVER_MIN_SIZE: ImageSize = { width: 1280, height: 720 };

/**
 * Seçilen alanın 16:9'dan izin verilen göreli sapması. Kırpma arayüzü alanı tam piksele yuvarlar;
 * 1280×720'de 1 piksellik yuvarlama ~%0,15 sapma yapar. %1 bundan geniş, gözle görülür bir oran
 * farkından dar.
 */
export const COVER_ASPECT_TOLERANCE = 0.01;

/** Uzun kenar en fazla 2.000 px'e küçültülür, büyütülmez (AC-1.2.1-03). */
export const MAX_LONG_EDGE = 2000;

/** Galeri 2–8, toplam en fazla 9 (ADR v8 §4.3). Üst sınırı veritabanı tetikleyicisi de korur. */
export const GALLERY_LIMITS = { min: 2, max: 8 } as const;
export const MAX_IMAGES_PER_PRODUCT = 9;

/** Kapağın sırası her zaman 0; galeri 1'den başlar (divizyon-veri · `product_images.position`). */
export const COVER_POSITION = 0;

/**
 * Bu task'ta görsel yüklenebilen durumlar (Tech Lead, 5 Ara). Yayındaki ürünün görselleri revizyondan
 * geçer (ADR v8 §4.4) ve T-008'de gelir; İnceleme Bekliyor'da form kilitli, Arşivlendi'de düzenleme yok.
 */
const UPLOADABLE_STATUSES: readonly ProductStatus[] = ["draft", "unpublished"];

export function canUploadImages(status: ProductStatus): boolean {
  return UPLOADABLE_STATUSES.includes(status);
}

export const IMAGE_MESSAGES = {
  tooLarge: `Dosya en fazla ${formatMegabytes(MAX_IMAGE_BYTES)} olabilir.`,
  invalidType: "Yalnızca JPEG, PNG ve WebP görselleri yüklenebilir.",
  invalidImage: "Dosya geçerli bir görsel değil ya da bozuk.",
  coverTooSmall: `Kapak görseli en az ${COVER_MIN_SIZE.width}×${COVER_MIN_SIZE.height} piksel olmalı.`,
  coverAspect: "Kapak için seçilen alan 16:9 oranında olmalı.",
  cropOutside: "Seçilen alan görselin dışına taşıyor. Alanı yeniden seçin.",
  cropMissing: "Kapak için 16:9 bir alan seçin.",
  coverExists:
    "Bu ürünün kapak görseli zaten var. Kapağı değiştirmek için önce mevcut kapağı silmeniz gerekir.",
  galleryFull: `Galeride en fazla ${GALLERY_LIMITS.max} görsel olabilir.`,
  productFull: `Bir üründe en fazla ${MAX_IMAGES_PER_PRODUCT} görsel olabilir.`,
  coverMissing: "Kapak görseli ekleyin.",
} as const;

/**
 * Yüklemeden önce tarayıcıda yapılan kontrol (yalnızca kullanıcı deneyimi; asıl denetim sunucuda).
 * Hata yoksa `null`.
 */
export function checkFileBeforeUpload(file: { size: number; type: string }): string | null {
  if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return IMAGE_MESSAGES.invalidType;
  }
  if (file.size > MAX_IMAGE_BYTES) return IMAGE_MESSAGES.tooLarge;
  return null;
}

/** Görsel, kurallara uyan bir kapak alanı seçilebilecek kadar büyük mü? */
export function isLargeEnoughForCover(size: ImageSize): boolean {
  const width = Math.min(size.width, (size.height * COVER_ASPECT.width) / COVER_ASPECT.height);
  return width >= COVER_MIN_SIZE.width;
}

/**
 * Kapak alanı kuralları (AC-1.2.1-02): alan görselin içinde, oran 16:9, en az 1280×720.
 * `image`: EXIF yönü uygulanmış boyut (tarayıcının gösterdiği). Hata yoksa `null`.
 */
export function checkCoverCrop(crop: CropArea, image: ImageSize): string | null {
  const values = [crop.x, crop.y, crop.width, crop.height];
  if (
    !values.every((v) => Number.isInteger(v) && v >= 0) ||
    crop.width === 0 ||
    crop.height === 0
  ) {
    return IMAGE_MESSAGES.cropOutside;
  }
  if (crop.x + crop.width > image.width || crop.y + crop.height > image.height) {
    return IMAGE_MESSAGES.cropOutside;
  }
  const target = COVER_ASPECT.width / COVER_ASPECT.height;
  if (Math.abs(crop.width / crop.height / target - 1) > COVER_ASPECT_TOLERANCE) {
    return IMAGE_MESSAGES.coverAspect;
  }
  if (crop.width < COVER_MIN_SIZE.width || crop.height < COVER_MIN_SIZE.height) {
    return IMAGE_MESSAGES.coverTooSmall;
  }
  return null;
}

/**
 * İncelemeye gönderim için görsel eksikleri (AC-1.2.1-01, AC-1.2.1-05): kapak zorunlu, galeride en az
 * 2 görsel. Eksik yoksa boş dizi. Ekran uyarısı bunu gösterir; gönderim akışı (T-014) aynı kuralla
 * sunucuda engeller.
 */
export function checkImagesComplete(images: readonly { kind: string }[]): string[] {
  const missing: string[] = [];
  if (!images.some((i) => i.kind === "cover")) missing.push(IMAGE_MESSAGES.coverMissing);
  const gallery = images.filter((i) => i.kind === "gallery").length;
  if (gallery < GALLERY_LIMITS.min) {
    missing.push(
      `En az ${GALLERY_LIMITS.min} galeri görseli ekleyin (${GALLERY_LIMITS.min - gallery} eksik).`,
    );
  }
  return missing;
}

/**
 * İstenen galeri sırası mevcut galeriyle aynı görsel kümesi mi (eksik, fazla, tekrar yok)?
 * Eşzamanlı bir ekleme ya da silme olduysa küme tutmaz; sıra yazılmaz (AC-1.2.1-05).
 */
export function isSameGallerySet(
  currentIds: readonly string[],
  orderedIds: readonly string[],
): boolean {
  if (currentIds.length !== orderedIds.length) return false;
  const requested = new Set(orderedIds);
  if (requested.size !== orderedIds.length) return false;
  return currentIds.every((id) => requested.has(id));
}

/** Galeride `index`'teki görseli bir adım öne (-1) ya da geriye (+1) taşır; sınırda aynı diziyi döndürür. */
export function moveItem<T>(items: readonly T[], index: number, step: -1 | 1): T[] {
  const target = index + step;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) {
    return [...items];
  }
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** 4194304 → "4 MB" (kural metinleri için). */
export function formatMegabytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1).replace(".", ",")} MB`;
}
