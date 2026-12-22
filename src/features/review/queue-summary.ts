import { getReviewItemHref } from "./queue";
import type { ReviewQueueItem } from "./queue-types";

export type WaitingItem = Pick<ReviewQueueItem, "productId" | "name" | "submittedAt">;

const ROW_LIMIT = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

const istanbul_day = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Istanbul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** "2 gündür"; bugün geldiyse "Bugün geldi". Gün farkı Europe/Istanbul takvimine göredir. */
export function waiting_label(submitted_at: string, now: Date): string {
  const day = (date: Date) => Date.parse(istanbul_day.format(date));
  const days = Math.round((day(now) - day(new Date(submitted_at))) / DAY_MS);
  return days > 0 ? `${days} gündür` : "Bugün geldi";
}

/**
 * İnceleme kuyruğundan Program Ekibi'nin karşılama kartı ve Hesap sekmesi özeti (T-198).
 * `items` kuyruk sırasıyla gelir: en uzun bekleyen önde (`buildReviewQueue`).
 */
export function summarize_queue(items: readonly WaitingItem[], now: Date) {
  const count = items.length;
  const waiting = count > 0;
  const panel = { label: "İnceleme paneli", href: "/review", urgent: false };
  return {
    sentence: waiting ? `${count} ürün inceleme bekliyor.` : "İnceleme bekleyen ürün yok.",
    detail: waiting ? "En uzun bekleyenler önde." : null,
    rows: items.slice(0, ROW_LIMIT).map((item) => ({
      id: item.productId,
      name: item.name,
      status: waiting_label(item.submittedAt, now),
      href: getReviewItemHref(item),
      action: "İncele",
      urgent: false,
    })),
    desktop: panel,
    mobile: waiting ? { ...panel, label: "İncele", urgent: true } : panel,
    tag: waiting ? String(count) : null,
    pending: waiting,
  };
}
