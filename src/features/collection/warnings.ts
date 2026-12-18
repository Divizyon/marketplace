/**
 * Aynı başlık uyarısı (AC-8.1.1-04). Kaydı engellemez; veritabanı da aynı başlığı kabul eder.
 */
import { normalizeText } from "@/shared/text";

export const SAME_TITLE_WARNING = "Bu başlıkla bir koleksiyon zaten var. Yine de kaydedebilirsin.";
export const COVER_FAILED_WARNING =
  "Koleksiyon oluşturuldu, ama kapak yüklenemedi. Aşağıdaki Kapak bölümünden tekrar ekleyebilirsin.";
export const SAME_TITLE_SAVED_WARNING =
  "Bu başlıkla başka bir koleksiyon da var. Koleksiyon yine de oluşturuldu; istersen başlığı değiştirebilirsin.";

/** Kırpılmış, boşlukları teke inmiş, Türkçe küçük harf (İ/i, I/ı korunur). */
function comparable_title(title: string): string {
  return normalizeText(title).replace(/\s+/g, " ").toLocaleLowerCase("tr-TR");
}

export function has_same_title(title: string, existing: readonly string[]): boolean {
  const target = comparable_title(title);
  return target !== "" && existing.some((other) => comparable_title(other) === target);
}

/** Vitrinden kalktığı için koleksiyonda görünmeyen ürünler (AC-8.1.1-03). */
export function hidden_products_text(count: number): string {
  return `${count} ürün yayında olmadığı için koleksiyonda görünmüyor. Yeniden yayımlanırsa kendiliğinden geri gelir.`;
}
