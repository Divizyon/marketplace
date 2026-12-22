import { check_crop, IMAGE_FILE_MESSAGES, is_large_enough } from "@/shared/images/rules";
import type { CropRule } from "@/shared/images/types";
import { COVER_MISSING_MESSAGE, GALLERY_LIMITS } from "@/shared/product-rules/images";
import type { ProductStatus } from "@/shared/product-status";
import type { CropArea, ImageSize } from "./image-types";

/**
 * Görsel kuralları (US-1.2.1 · AC-1.2.1-01…04, ADR v8 §4.3, docs/kararlar.md · B-14). Saf modül:
 * istemci (yükleme öncesi kontrol, kural metinleri) ve sunucu (asıl denetim) aynı sabitleri kullanır.
 * Dosya boyutu, tür ve kırpma denetimi `shared/images/rules.ts`'tedir; buradan da dışa açılır.
 */
export {
  ACCEPTED_IMAGE_TYPES,
  check_file_before_upload as checkFileBeforeUpload,
  format_megabytes as formatMegabytes,
  MAX_IMAGE_BYTES,
  MAX_LONG_EDGE,
  MAX_STORED_IMAGE_BYTES,
} from "@/shared/images/rules";

/** Kapak: 3:1 ve en az 1500×500 (AC-1.2.1-02). Ürün sayfasındaki geniş kapak şeridiyle aynı oran. */
export const COVER_ASPECT = { width: 3, height: 1 } as const;
export const COVER_MIN_SIZE: ImageSize = { width: 1500, height: 500 };

/**
 * Galeri 2–8, toplam en fazla 9 (ADR v8 §4.3). `GALLERY_LIMITS` `shared/product-rules/images.ts`'tedir
 * (T-058; gönderim kontrolü de kullanır); buradan da dışa açılır.
 */
export { GALLERY_LIMITS };
export const MAX_IMAGES_PER_PRODUCT = 9;

/** Kapağın sırası her zaman 0; galeri 1'den başlar (divizyon-veri · `product_images.position`). */
export const COVER_POSITION = 0;

/**
 * Ürün logosu (T-156): isteğe bağlı, kare ve en az 256×256 (ekip logosuyla aynı kural ·
 * AC-7.3.2-02); ürün başına en fazla 1, sırası 0. 9 görsel sınırına sayılmaz.
 */
export const LOGO_ASPECT = { width: 1, height: 1 } as const;
export const LOGO_MIN_SIZE: ImageSize = { width: 256, height: 256 };
export const LOGO_POSITION = 0;

/**
 * Bu task'ta görsel yüklenebilen durumlar (Tech Lead, 5 Ara). Yayındaki ürünün görselleri revizyondan
 * geçer (ADR v8 §4.4) ve T-008'de gelir; İnceleme Bekliyor'da form kilitli, Arşivlendi'de düzenleme yok.
 */
const UPLOADABLE_STATUSES: readonly ProductStatus[] = ["draft", "unpublished"];

export function canUploadImages(status: ProductStatus): boolean {
  return UPLOADABLE_STATUSES.includes(status);
}

export const IMAGE_MESSAGES = {
  ...IMAGE_FILE_MESSAGES,
  coverTooSmall: `Kapak görseli en az ${COVER_MIN_SIZE.width}×${COVER_MIN_SIZE.height} piksel olmalı.`,
  coverAspect: "Kapak için seçilen alan 3:1 oranında olmalı.",
  cropMissing: "Kapak için 3:1 bir alan seçin.",
  coverExists:
    "Bu ürünün kapak görseli zaten var. Kapağı değiştirmek için önce mevcut kapağı silmeniz gerekir.",
  logoTooSmall: `Logo en az ${LOGO_MIN_SIZE.width}×${LOGO_MIN_SIZE.height} piksel olmalı.`,
  logoAspect: "Logo için seçilen alan kare olmalı.",
  logoCropMissing: "Logo için kare bir alan seçin.",
  logoExists:
    "Bu ürünün logosu zaten var. Logoyu değiştirmek için önce mevcut logoyu silmeniz gerekir.",
  galleryFull: `Galeride en fazla ${GALLERY_LIMITS.max} görsel olabilir.`,
  productFull: `Bir üründe en fazla ${MAX_IMAGES_PER_PRODUCT} görsel olabilir.`,
  coverMissing: COVER_MISSING_MESSAGE,
} as const;

/** Kapak alanının kuralı (AC-1.2.1-02): 3:1 ve en az 1500×500. */
export const COVER_CROP_RULE: CropRule = {
  aspect: COVER_ASPECT,
  min_size: COVER_MIN_SIZE,
  messages: {
    too_small: IMAGE_MESSAGES.coverTooSmall,
    aspect: IMAGE_MESSAGES.coverAspect,
    missing: IMAGE_MESSAGES.cropMissing,
  },
};

/** Logo alanının kuralı (T-156): kare ve en az 256×256. */
export const LOGO_CROP_RULE: CropRule = {
  aspect: LOGO_ASPECT,
  min_size: LOGO_MIN_SIZE,
  messages: {
    too_small: IMAGE_MESSAGES.logoTooSmall,
    aspect: IMAGE_MESSAGES.logoAspect,
    missing: IMAGE_MESSAGES.logoCropMissing,
  },
};

/** Kırpılan türlerin kuralı; galeri kırpılmaz. */
export function cropRuleOf(kind: "cover" | "logo"): CropRule {
  return kind === "logo" ? LOGO_CROP_RULE : COVER_CROP_RULE;
}

/** Görsel, kurallara uyan bir kapak alanı seçilebilecek kadar büyük mü? */
export function isLargeEnoughForCover(size: ImageSize): boolean {
  return is_large_enough(COVER_CROP_RULE, size);
}

/** Logo alanı seçilebilecek kadar büyük mü (en az 256×256)? */
export function isLargeEnoughForLogo(size: ImageSize): boolean {
  return is_large_enough(LOGO_CROP_RULE, size);
}

/** Logo alanı kuralları (T-156): kare, en az 256×256. Hata yoksa `null`. */
export function checkLogoCrop(crop: CropArea, image: ImageSize): string | null {
  return check_crop(LOGO_CROP_RULE, crop, image);
}

/** Kapak alanı kuralları (AC-1.2.1-02). Hata yoksa `null`. */
export function checkCoverCrop(crop: CropArea, image: ImageSize): string | null {
  return check_crop(COVER_CROP_RULE, crop, image);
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
