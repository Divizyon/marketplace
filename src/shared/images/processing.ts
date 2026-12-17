import "server-only";
import sharp from "sharp";
import {
  check_crop,
  IMAGE_FILE_MESSAGES,
  MAX_IMAGE_BYTES,
  MAX_LONG_EDGE,
  MAX_STORED_IMAGE_BYTES,
} from "./rules";
import type { CropArea, CropRule, ImageSize } from "./types";

/**
 * Görsel denetimi ve işleme (AC-1.2.1-02, 03 · B-14). Yalnızca sunucuda, `sharp` ile.
 * Sıra: boyut → içerik (sihirli baytlar + sharp'ın okuduğu biçim aynı olmalı) → EXIF yönünün
 * uygulanması → kural verildiyse kırpma ve en küçük boyut → uzun kenar en fazla 2.000 px → aynı biçimde
 * yeniden kodlama. Çıktıya üst veri yazılmaz (`keepMetadata`/`withMetadata` çağrılmaz): EXIF,
 * konum ve kamera bilgisi düşer.
 */

export type ImageFormat = "jpeg" | "png" | "webp";

export type ProcessedImage = {
  buffer: Buffer;
  format: ImageFormat;
  /** Depolama anahtarındaki uzantı (veritabanı kısıtları: jpg|jpeg|png|webp). */
  extension: "jpg" | "png" | "webp";
  contentType: "image/jpeg" | "image/png" | "image/webp";
  width: number;
  height: number;
};

export type ProcessImageResult = { ok: true; data: ProcessedImage } | { ok: false; error: string };

/**
 * Açılmadan önce reddedilen piksel sayısı (sıkıştırma bombasına karşı). 4 MB'lık bir dosya
 * normalde 50 MP'yi geçmez; sharp'ın varsayılanı (~268 MP) sunucu belleği için fazla.
 */
const MAX_INPUT_PIXELS = 50_000_000;

const OUTPUT: Record<
  ImageFormat,
  Omit<ProcessedImage, "buffer" | "format" | "width" | "height">
> = {
  jpeg: { extension: "jpg", contentType: "image/jpeg" },
  png: { extension: "png", contentType: "image/png" },
  webp: { extension: "webp", contentType: "image/webp" },
};

/** Dosyanın ilk baytlarından biçimi bulur; MIME başlığına ve uzantıya güvenilmez. */
export function detect_image_format(bytes: Uint8Array): ImageFormat | null {
  const starts = (sig: number[], offset = 0) => sig.every((b, i) => bytes[offset + i] === b);
  if (starts([0xff, 0xd8, 0xff])) return "jpeg";
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  // "RIFF" .... "WEBP"
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return "webp";
  return null;
}

/** `cropping` verilmezse görsel kırpılmaz; verilirse alan zorunludur ve kurala uymalıdır. */
export async function process_image(
  input: Buffer,
  cropping: { rule: CropRule; crop: CropArea | null } | null,
): Promise<ProcessImageResult> {
  if (input.byteLength > MAX_IMAGE_BYTES) return { ok: false, error: IMAGE_FILE_MESSAGES.tooLarge };

  const format = detect_image_format(input);
  if (!format) return { ok: false, error: IMAGE_FILE_MESSAGES.invalidType };

  let oriented: ImageSize;
  let palette: boolean;
  try {
    const meta = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
    // Uzantısı/başı tutup içi başka biçim olan dosya reddedilir.
    if (meta.format !== format) return { ok: false, error: IMAGE_FILE_MESSAGES.invalidImage };
    // autoOrient: EXIF yönü uygulanmış boyut; tarayıcı kırpma alanını bu boyuta göre verir.
    oriented = { width: meta.autoOrient.width, height: meta.autoOrient.height };
    palette = meta.isPalette;
  } catch {
    return { ok: false, error: IMAGE_FILE_MESSAGES.invalidImage };
  }

  const crop = cropping?.crop ?? null;
  if (cropping) {
    if (!crop) return { ok: false, error: cropping.rule.messages.missing };
    const crop_error = check_crop(cropping.rule, crop, oriented);
    if (crop_error) return { ok: false, error: crop_error };
  }

  try {
    // rotate() (açısız) EXIF yönünü extract'tan önce uygular: koordinatlar görünen görsele göredir.
    let pipeline = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).rotate();
    if (crop) {
      pipeline = pipeline.extract({
        left: crop.x,
        top: crop.y,
        width: crop.width,
        height: crop.height,
      });
    }
    pipeline = pipeline.resize({
      width: MAX_LONG_EDGE,
      height: MAX_LONG_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    });
    pipeline =
      format === "jpeg"
        ? pipeline.jpeg({ quality: 85, mozjpeg: true })
        : format === "png"
          ? pipeline.png({ compressionLevel: 9, palette })
          : pipeline.webp({ quality: 85 });

    const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });
    if (data.byteLength > MAX_STORED_IMAGE_BYTES) {
      return { ok: false, error: IMAGE_FILE_MESSAGES.processedTooLarge };
    }
    return {
      ok: true,
      data: { buffer: data, format, width: info.width, height: info.height, ...OUTPUT[format] },
    };
  } catch {
    return { ok: false, error: IMAGE_FILE_MESSAGES.invalidImage };
  }
}
