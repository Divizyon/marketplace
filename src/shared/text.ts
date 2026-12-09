/**
 * Metin normalleştirme: formlar, sunucu doğrulaması ve revizyon karşılaştırması aynı kuralı kullanır.
 *
 * Kırpmasız normalleştirme:
 *  - satır sonları `\n`'e çevrilir (textarea form gönderiminde `\r\n` yollar, tarayıcıdaki sayaç `\n` sayar)
 *  - Unicode NFC'ye çevrilir (macOS'tan yapıştırılan ayrık "ü"/"ş" tek karakter sayılsın)
 */
export function normalizeRaw(value: string): string {
  return value.replace(/\r\n?/g, "\n").normalize("NFC");
}

/** Kaydedilen biçim: normalleştirilmiş ve baş/son boşluğu kırpılmış metin (AC-1.1.1-04). */
export function normalizeText(value: string): string {
  return normalizeRaw(value).trim();
}
