/**
 * Kaydı engellemeyen uyarılar (AC-4.1.1-03): geçmiş etkinlik tarihi ve aynı başlık.
 * Veritabanı ikisini de kabul eder (divizyon-veri #220 · docs/marketplace/secki.md).
 */
import { normalizeText } from "@/shared/text";
import { isValidDate } from "./schemas";

export const PAST_EVENT_DATE_WARNING =
  "Etkinlik tarihi geçmişte. Yine de seçkiyi oluşturabilirsin.";

export const SAME_TITLE_WARNING =
  "Bu başlıkla bir seçki zaten var. Yine de seçkiyi oluşturabilirsin.";

/** Kayıttan sonra düzenleme ekranında (`?same_title=1`): seçki oluşturuldu, uyarı kaçırılmaz. */
export const SAME_TITLE_SAVED_WARNING =
  "Bu başlıkla başka bir seçki de var. Seçki yine de oluşturuldu; istersen başlığı değiştirebilirsin.";

/** Adresteki `?same_title=` değeri yalnızca "1" ise uyarı gösterilir. */
export function parseSameTitleFlag(raw: string | string[] | undefined): boolean {
  return (Array.isArray(raw) ? raw[0] : raw) === "1";
}

/**
 * Vitrinden kalkmış ürün sayısı uyarısı (T-066 · AC-4.1.3-06). Seçki detayı ve seçki listesi
 * (T-067 · AC-4.1.4-01) aynı metni kullanır.
 */
export function unpublishedProductsText(count: number): string {
  return count === 1 ? "1 ürün artık yayında değil." : `${count} ürün artık yayında değil.`;
}

/** Europe/Istanbul saatine göre bugünün tarihi, `YYYY-MM-DD` (ADR v8 §2: Europe/Istanbul gösterilir). */
export function todayInIstanbul(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Etkinlik tarihi İstanbul'a göre bugünden önce mi? Bugün geçmiş sayılmaz; geçersiz tarih uyarı vermez. */
export function isPastEventDate(eventDate: string, now: Date = new Date()): boolean {
  return isValidDate(eventDate) && eventDate < todayInIstanbul(now);
}

/** Karşılaştırma biçimi: kırpılmış, iç boşlukları teke inmiş, Türkçe küçük harf (İ/i, I/ı korunur). */
function comparableTitle(title: string): string {
  return normalizeText(title).replace(/\s+/g, " ").toLocaleLowerCase("tr-TR");
}

/**
 * Başlık mevcut seçki başlıklarından biriyle aynı mı? Büyük/küçük harf ve fazladan boşluk fark sayılmaz.
 * Mevcut başlıklar sunucudan okunur (actions.ts · checkSameSelectionTitle).
 */
export function hasSameTitle(title: string, existingTitles: readonly string[]): boolean {
  const target = comparableTitle(title);
  if (!target) return false;
  return existingTitles.some((existing) => comparableTitle(existing) === target);
}

/**
 * Kopyalamada alınmayan ürünler (T-070 · AC-4.1.7-02). `done` false: formda önceden bildirim
 * ("kopyalanmayacak"); true: kopya açıldıktan sonra ("kopyalanmadı").
 */
export function skippedProductsText(count: number, done: boolean): string {
  return `${count} ürün yayında olmadığı için ${done ? "kopyalanmadı" : "kopyalanmayacak"}.`;
}

/** Adresteki `?skipped=N` değerini okur; pozitif tam sayı değilse bildirim gösterilmez (0). */
export function parseSkippedCount(raw: string | undefined): number {
  if (!raw || !/^\d{1,4}$/.test(raw)) return 0;
  return Number(raw);
}
