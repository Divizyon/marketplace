/**
 * Kaydı engellemeyen uyarılar (AC-4.1.1-03): geçmiş etkinlik tarihi. Veritabanı kabul eder
 * (divizyon-veri #220 · docs/marketplace/secki.md). Aynı başlık artık uyarı değil, engeldir
 * (T-170 · PO kararı 21 Ara): kural `titles.ts`'te.
 */
import { isValidDate } from "./schemas";

export const PAST_EVENT_DATE_WARNING =
  "Etkinlik tarihi geçmişte. Yine de seçkiyi oluşturabilirsin.";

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
