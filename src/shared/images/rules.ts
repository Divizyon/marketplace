import type { CropArea, CropRule, ImageSize } from "./types";

/**
 * Bütün görsel yüklemelerinin ortak kuralları (ADR v8 §4.3, docs/kararlar.md · B-14). Saf modül:
 * istemci (yükleme öncesi kontrol) ve sunucu (asıl denetim) aynı sabitleri kullanır. Türe özgü
 * kurallar (oran, en küçük boyut, sayı) kendi feature'ındadır ve `CropRule` olarak verilir.
 */

/**
 * Dosya başına üst sınır: 4 MB (Tech Lead, 5 Ara). Vercel'in istek gövdesi sınırı 4,5 MB; FormData
 * gövdeyi biraz büyüttüğü için pay bırakıldı.
 * shortcut: AC-1.2.1-03 ve ADR v8 §4.3 5 MB diyor; PO teyidi bekleniyor. Karar değişirse yalnızca bu sabit değişir.
 */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

/** FormData'nın getirdiği ek bayt payı; Content-Length bu payla sınırı aşıyorsa gövde okunmaz. */
export const FORM_OVERHEAD_BYTES = 64 * 1024;

/** Özel bucket’ın 5 MiB çıktı sınırı (divizyon-veri · medya bucket migration’ı). */
export const MAX_STORED_IMAGE_BYTES = 5 * 1024 * 1024;

/** Kabul edilen türler (AC-1.2.1-03). Sunucu dosya uzantısına ya da MIME başlığına değil içeriğe bakar. */
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Uzun kenar en fazla 2.000 px'e küçültülür, büyütülmez (AC-1.2.1-03). */
export const MAX_LONG_EDGE = 2000;

/**
 * Seçilen alanın istenen orandan izin verilen göreli sapması. Kırpma arayüzü alanı tam piksele
 * yuvarlar; 1280×720'de 1 piksellik yuvarlama ~%0,15 sapma yapar. %1 bundan geniş, gözle görülür
 * bir oran farkından dar.
 */
export const CROP_ASPECT_TOLERANCE = 0.01;

export const IMAGE_FILE_MESSAGES = {
  tooLarge: `Dosya en fazla ${format_megabytes(MAX_IMAGE_BYTES)} olabilir.`,
  processedTooLarge: "İşlenen görsel depolama sınırını aşıyor. Daha küçük bir görsel seçin.",
  invalidType: "Yalnızca JPEG, PNG ve WebP görselleri yüklenebilir.",
  invalidImage: "Dosya geçerli bir görsel değil ya da bozuk.",
  cropOutside: "Seçilen alan görselin dışına taşıyor. Alanı yeniden seçin.",
} as const;

/**
 * Yüklemeden önce tarayıcıda yapılan kontrol (yalnızca kullanıcı deneyimi; asıl denetim sunucuda).
 * Hata yoksa `null`.
 */
export function check_file_before_upload(file: { size: number; type: string }): string | null {
  if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return IMAGE_FILE_MESSAGES.invalidType;
  }
  if (file.size > MAX_IMAGE_BYTES) return IMAGE_FILE_MESSAGES.tooLarge;
  return null;
}

/** Görsele sığan, istenen orandaki en geniş alanın genişliği. */
export function widest_crop(rule: CropRule, size: ImageSize): number {
  return Math.min(size.width, (size.height * rule.aspect.width) / rule.aspect.height);
}

/** Görsel, kurala uyan bir alan seçilebilecek kadar büyük mü? */
export function is_large_enough(rule: CropRule, size: ImageSize): boolean {
  return widest_crop(rule, size) >= rule.min_size.width;
}

/**
 * Seçilen alanın kuralları: görselin içinde, istenen oranda ve yeterince büyük.
 * `image`: EXIF yönü uygulanmış boyut (tarayıcının gösterdiği). Hata yoksa `null`.
 */
export function check_crop(rule: CropRule, crop: CropArea, image: ImageSize): string | null {
  const values = [crop.x, crop.y, crop.width, crop.height];
  if (
    !values.every((v) => Number.isInteger(v) && v >= 0) ||
    crop.width === 0 ||
    crop.height === 0
  ) {
    return IMAGE_FILE_MESSAGES.cropOutside;
  }
  if (crop.x + crop.width > image.width || crop.y + crop.height > image.height) {
    return IMAGE_FILE_MESSAGES.cropOutside;
  }
  const target = rule.aspect.width / rule.aspect.height;
  if (Math.abs(crop.width / crop.height / target - 1) > CROP_ASPECT_TOLERANCE) {
    return rule.messages.aspect;
  }
  if (crop.width < rule.min_size.width || crop.height < rule.min_size.height) {
    return rule.messages.too_small;
  }
  return null;
}

/** 4194304 → "4 MB" (kural metinleri için). */
export function format_megabytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1).replace(".", ",")} MB`;
}
