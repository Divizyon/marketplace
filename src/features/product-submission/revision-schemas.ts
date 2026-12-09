/**
 * Revizyon formunun gizli alanları ve doğrulamaya hazırlık (T-006 · Aşama B). Saf fonksiyonlar:
 * "use server" dosyası (revision-actions.ts) yalnızca async fonksiyon dışa açabildiği için burada.
 */
import type { RevisionImage, RevisionValues } from "@/shared/revision/revision-fields";
import type { ProductDraft } from "./types";

/**
 * Gizli alan adları. `product_id` ürün formuyla aynı ad. Revizyon formunda sürüm revizyonun kendi
 * `updated_at`'idir; olgunluk formunda ürünün `updated_at`'i (Ö-2).
 */
export const REVISION_VERSION_FIELDS = {
  productId: "product_id",
  revisionId: "revision_id",
  revisionUpdatedAt: "revision_updated_at",
  productUpdatedAt: "product_updated_at",
} as const;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function read(formData: FormData, name: string): string {
  const raw = formData.get(name);
  return typeof raw === "string" ? raw.trim() : "";
}

const isTimestamp = (value: string) => !Number.isNaN(Date.parse(value));

/**
 * Kaydetme için: ürün id'si zorunlu (uuid); revizyon sürümü boşsa "açık revizyon yok"
 * (`revisionUpdatedAt: null`), doluysa geçerli bir zaman olmalı. Diğer her durum geçersizdir.
 */
export function parseRevisionSaveVersion(
  formData: FormData,
): { ok: true; productId: string; revisionUpdatedAt: string | null } | { ok: false } {
  const productId = read(formData, REVISION_VERSION_FIELDS.productId);
  const updatedAt = read(formData, REVISION_VERSION_FIELDS.revisionUpdatedAt);
  if (!UUID_PATTERN.test(productId)) return { ok: false };
  if (!updatedAt) return { ok: true, productId, revisionUpdatedAt: null };
  if (!isTimestamp(updatedAt)) return { ok: false };
  return { ok: true, productId, revisionUpdatedAt: updatedAt };
}

/**
 * Olgunluk kaydı için: ürün id'si (uuid) ve ürünün sürümü zorunlu, sürüm geçerli bir zaman olmalı.
 * `set_product_maturity` ürünün `updated_at`'ine koşulludur (Ö-2, Tech Lead).
 */
export function parseMaturityVersion(
  formData: FormData,
):
  | { ok: true; productId: string; productUpdatedAt: string }
  | { ok: false; productId: string | null } {
  const productId = read(formData, REVISION_VERSION_FIELDS.productId);
  const updatedAt = read(formData, REVISION_VERSION_FIELDS.productUpdatedAt);
  if (!UUID_PATTERN.test(productId)) return { ok: false, productId: null };
  if (!updatedAt || !isTimestamp(updatedAt)) return { ok: false, productId };
  return { ok: true, productId, productUpdatedAt: updatedAt };
}

/**
 * Gönderim ve geri çekme için: ürün ve revizyon id'si zorunlu (uuid). `requireUpdatedAt` ise
 * revizyon sürümü de zorunlu ve geçerli bir zaman olmalı (gönderim sürüme koşulludur).
 */
export function parseRevisionRef(
  formData: FormData,
  { requireUpdatedAt }: { requireUpdatedAt: boolean },
):
  | { ok: true; productId: string; revisionId: string; revisionUpdatedAt: string | null }
  | { ok: false } {
  const productId = read(formData, REVISION_VERSION_FIELDS.productId);
  const revisionId = read(formData, REVISION_VERSION_FIELDS.revisionId);
  const updatedAt = read(formData, REVISION_VERSION_FIELDS.revisionUpdatedAt);
  if (!UUID_PATTERN.test(productId) || !UUID_PATTERN.test(revisionId)) return { ok: false };
  if (requireUpdatedAt && !isTimestamp(updatedAt)) return { ok: false };
  return { ok: true, productId, revisionId, revisionUpdatedAt: updatedAt || null };
}

/**
 * Doğrulamaya girecek form verisi: slug ve maturity revizyona girmez (revision-types.ts).
 *  - slug yayındaki değerle değiştirilir: alan ekranda salt okunur (readOnly, formla gönderilir)
 *    ama gelen değere güvenilmez, yok sayılır; gönderim doğrulaması zorunluluğunu bu değerle geçer
 *  - maturity boşaltılır: ayrı ve incelemesiz action'la yazılır (setPublishedMaturity); "Yayında"
 *    kuralı burada aranmaz
 * Girdi değiştirilmez, kopya döner.
 */
export function prepareRevisionFormData(formData: FormData, publishedSlug: string): FormData {
  const copy = new FormData();
  formData.forEach((value, key) => copy.append(key, value));
  copy.set("slug", publishedSlug);
  copy.delete("maturity");
  return copy;
}

/**
 * Doğrulanmış form verisinden revizyon değerleri. `video_url` ürün formunda yok (bağlantılar
 * ekranında); bu adımda yayındaki değer verilir, böylece fark çıkmaz ve `changes`'e girmez.
 * Sonraki adım: bağlantılarla birlikte.
 * `images` formda yok (görsel bölümü ayrı kaydeder); verilen liste taslaktaki öneri ya da yayındaki
 * listedir: böylece form kaydı görsel önerisini korur, değiştirmez.
 *
 * TODO(T-008/T-009): video_url bağlantı revizyonuyla `changes`'e girdiğinde bu fonksiyon yayındaki
 * değeri değil, gelen değeri almalı; yoksa değişiklik sessizce kaybolur (K-5).
 */
export function toRevisionValues(
  draft: ProductDraft,
  publishedVideoUrl: string | null,
  images: readonly RevisionImage[],
): RevisionValues {
  return {
    name: draft.name,
    summary: draft.summary,
    description: draft.description,
    category: draft.category,
    platform: draft.platform,
    source: draft.source,
    partner_id: draft.partner_id,
    support_email: draft.support_email,
    video_url: publishedVideoUrl,
    technologies: draft.technologies,
    images: [...images],
  };
}
