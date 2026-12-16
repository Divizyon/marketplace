/**
 * Koleksiyonun yayın tarihleri (T-128 · AC-8.1.4-01). Saf modüldür; istemci ve sunucu aynı kuralı
 * kullanır. İleri başlangıçlı koleksiyon hemen `published` kaydedilir; ziyaretçi görünümü
 * (`public_collections`) tarihleri İstanbul gününe göre süzdüğü için gününde kendiliğinden açılır ve
 * bitiş gününden sonra görünmez. Kaydın durumunu `closed` yapacak zamanlanmış iş divizyon-veri'dedir.
 */
import { formatDate } from "@/shared/format";
import type { CollectionPublication, CollectionSchedule, CollectionScheduleErrors } from "./types";

/** `scheduled`: yayında ama günü gelmedi. `expired`: yayında ama bitiş günü geçti. */
export type CollectionPhase = "draft" | "scheduled" | "live" | "expired" | "closed";

export function collection_phase(
  { status, starts_on, ends_on }: Omit<CollectionPublication, "is_featured">,
  today: string,
): CollectionPhase {
  if (status !== "published") return status;
  if (ends_on !== null && ends_on < today) return "expired";
  return starts_on !== null && starts_on > today ? "scheduled" : "live";
}

/** Yayındaki koleksiyonun tarih bilgisi; tarih yoksa ve diğer durumlarda `null`. */
export function schedule_text(collection: CollectionPublication, today: string): string | null {
  const { starts_on, ends_on } = collection;
  const phase = collection_phase(collection, today);
  if (phase === "expired") return "Süresi doldu";
  const parts = [
    phase === "scheduled" && starts_on ? `Açılış: ${formatDate(starts_on)}` : null,
    (phase === "scheduled" || phase === "live") && ends_on ? `Bitiş: ${formatDate(ends_on)}` : null,
  ].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(" · ") : null;
}

function is_date(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export type ScheduleValidation =
  | { ok: true; data: { starts_on: string | null; ends_on: string | null } }
  | { ok: false; field_errors: CollectionScheduleErrors };

/** İki tarih de isteğe bağlıdır. Geçmiş başlangıç kabul edilir (hemen açık); geçmiş bitiş edilmez. */
export function validate_schedule(schedule: CollectionSchedule, today: string): ScheduleValidation {
  const starts_on = schedule.starts_on.trim() || null;
  const ends_on = schedule.ends_on.trim() || null;
  const field_errors: CollectionScheduleErrors = {};
  if (starts_on !== null && !is_date(starts_on)) {
    field_errors.starts_on = "Geçerli bir başlangıç tarihi gir.";
  }
  if (ends_on !== null && !is_date(ends_on)) {
    field_errors.ends_on = "Geçerli bir bitiş tarihi gir.";
  } else if (ends_on !== null && ends_on < today) {
    field_errors.ends_on = "Bitiş tarihi bugünden önce olamaz.";
  } else if (ends_on !== null && starts_on !== null && ends_on < starts_on) {
    field_errors.ends_on = "Bitiş tarihi başlangıç tarihinden önce olamaz.";
  }
  if (Object.keys(field_errors).length > 0) return { ok: false, field_errors };
  return { ok: true, data: { starts_on, ends_on } };
}
