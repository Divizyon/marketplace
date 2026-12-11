/**
 * Yayındaki ürün güncelleme ekranının saf kuralları (T-006 · Aşama B · ekran).
 * Veri okumaz; PublishedProductEditor sorgu sonuçlarını buradan geçirir.
 */
import type { OpenRevision, PublishedRevisionSource } from "./revision-queries";
import type { ProductDraft } from "./types";

/** Ekran durumu: düzenlenebilir (açık revizyon yok ya da taslak) ya da incelemede (kilitli). */
export type RevisionView = "edit" | "pending";

export function getRevisionView(open: OpenRevision | null): RevisionView {
  return open?.status === "pending" ? "pending" : "edit";
}

/**
 * Formun açılış değerleri: yayındaki değerler, üstüne açık revizyonun `changes`'i.
 * `changes`'te olmayan anahtar "değişmedi" demektir; yayındaki değer kalır. `null` değer
 * "alan temizlendi"dir ve yayındaki değeri ezer. slug ve maturity her zaman yayındaki değerdir
 * (revizyona girmez). `video_url` ürün formunda yoktur.
 */
export function toRevisionFormValues(
  published: PublishedRevisionSource,
  open: OpenRevision | null,
): ProductDraft {
  const merged = { ...published.values, ...(open?.changes ?? {}) };
  return {
    name: merged.name,
    summary: merged.summary,
    description: merged.description,
    category: merged.category,
    platforms: merged.platforms,
    source: merged.source,
    sprint_id: merged.sprint_id,
    partner_id: merged.partner_id,
    support_email: merged.support_email,
    technologies: merged.technologies,
    slug: published.slug,
    maturity: published.maturity,
  };
}

/**
 * Formun bildiği kayıtlı taslak revizyon (sürüm ve değişiklik var mı). Yalnızca `draft` revizyon
 * kaydedilip gönderilebilir; incelemedeki revizyon ya da açık revizyon yoksa `null`.
 */
export function toSavedRevision(
  open: OpenRevision | null,
): { id: string; updated_at: string; hasChanges: boolean } | null {
  if (open?.status !== "draft") return null;
  return { id: open.id, updated_at: open.updated_at, hasChanges: open.changed_fields.length > 0 };
}
