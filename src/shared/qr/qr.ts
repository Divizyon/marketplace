import "server-only";
import sharp from "sharp";
import { renderSVG } from "uqr";

/** QR'ın etrafındaki boşluk (quiet zone): standart en az 4 modül ister. */
const QUIET_ZONE = 4;

/** Baskı ve indirme için PNG'nin en küçük kenarı (AC-4.1.5-02). */
export const QR_PNG_MIN_SIZE = 1000;

/**
 * Verilen metnin (URL) QR kodunu SVG olarak üretir. Sunucuda çalışır, ağ kullanmaz; aynı girdi
 * aynı çıktıyı verir. Hata düzeltme "M": sahne ekranında ve baskıda yeterli, kodu küçük tutar.
 * Boş metin `Error`, QR kapasitesini aşan metin `RangeError` fırlatır.
 */
export function qr_svg(text: string): string {
  if (text.length === 0) throw new Error("QR metni boş olamaz.");
  return renderSVG(text, { ecc: "M", border: QUIET_ZONE, pixelSize: 10 });
}

/**
 * QR'ı kare PNG olarak üretir (en az QR_PNG_MIN_SIZE). Modüller "nearest" ölçeklenir, kenarlar
 * bulanıklaşmaz.
 */
export async function qr_png(text: string, size = QR_PNG_MIN_SIZE): Promise<Buffer> {
  if (!Number.isInteger(size) || size < QR_PNG_MIN_SIZE) {
    throw new RangeError(`PNG kenarı en az ${QR_PNG_MIN_SIZE} piksel olmalı.`);
  }
  return sharp(Buffer.from(qr_svg(text)))
    .resize(size, size, { kernel: "nearest" })
    .png()
    .toBuffer();
}
