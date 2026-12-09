/**
 * Görsel kurallarından gönderim kontrolünün kullandığı kısım (T-058). Ürün ekibi (kayıt, gönderim)
 * ve Program Ekibi (önizleme, inceleme) aynı değerleri kullanır. Görsel kurallarının geri kalanı
 * `features/product-submission/image-rules.ts`'tedir; o dosya bunları aynı adlarla dışa açar.
 */

/** Galeri 2–8, toplam en fazla 9 (ADR v8 §4.3). Üst sınırı veritabanı tetikleyicisi de korur. */
export const GALLERY_LIMITS = { min: 2, max: 8 } as const;

/** Kapak görseli eksik mesajı; `IMAGE_MESSAGES.coverMissing` bu değerdir. */
export const COVER_MISSING_MESSAGE = "Kapak görseli ekleyin.";
