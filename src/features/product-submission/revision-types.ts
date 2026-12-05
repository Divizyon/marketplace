/**
 * Yayındaki ürün güncellemesi (revizyon) için ad kümesi ve tipler (T-006, Tech Lead kararları 5 Ara).
 *
 * `products`, `product_images` ve `product_links` her zaman YAYINDAKİ sürümü tutar. Güncelleme
 * `product_revisions` satırında, `changes` jsonb içinde bekler; ürün başına tek açık (draft/pending)
 * revizyon olur.
 *
 * TEK KAYNAK: `changes` anahtarları, `changed_fields` ve `rejected_fields` aynı ad kümesini kullanır.
 * `products` alanları için ad, kolon adıdır. SQL tarafı (`apply_product_revision`) ve T-021 bu
 * kümeyi aynen kullanır; bir anahtar eklenir ya da değişirse oralar da güncellenmelidir.
 *
 * Kümede OLMAYANLAR:
 *  - `slug`: yayındaki üründe salt okunur (PO kararı bekliyor). Değişebilir hale gelirse buraya
 *    eklenmeden önce eski adreslerin yönlendirmesi kararlaştırılmalı.
 *  - `maturity`: incelemesiz, anında yansır (AGENTS.md · Ürün kuralları); revizyona girmez.
 *  - Ürün ekibi üyeleri: incelemesiz, anında yansır.
 *  - `images`, `links`: SONRAKİ ADIM. Ad ayrıldı (`REVISION_FIELDS_NEXT_STEP`), ilk aşamada
 *    revizyona girmez.
 */

import type { FormState } from "@/shared/result";

/**
 * Anahtar → değer türü. Sıra, `changed_fields`'ın ve ekrandaki listelerin sırasıdır.
 *  - `text`: kırpılmış, NFC metin ya da `null` (boş = null)
 *  - `uuid`: kayıt kimliği ya da `null`
 *  - `codes`: sözlük kodları listesi; sırasız, tekrarsız
 */
const REVISION_FIELD_KINDS = {
  name: "text",
  summary: "text",
  description: "text",
  category: "text", // categories.code
  platform: "text", // platforms.code
  source: "text", // sources.code
  partner_id: "uuid", // partners.id
  support_email: "text",
  video_url: "text", // biçim doğrulaması T-009'da
  technologies: "codes", // technologies.code[] → product_technologies
} as const;

export type RevisionFieldKind = (typeof REVISION_FIELD_KINDS)[keyof typeof REVISION_FIELD_KINDS];

export type RevisionField = keyof typeof REVISION_FIELD_KINDS;

/** Revizyona giren anahtarlar, sıralı. */
export const REVISION_FIELDS = Object.keys(REVISION_FIELD_KINDS) as RevisionField[];

export function revisionFieldKind(field: RevisionField): RevisionFieldKind {
  return REVISION_FIELD_KINDS[field];
}

/**
 * Sonraki adım: görsel ve bağlantı revizyonu. Adlar ayrıldı; ilk aşamada kullanılmaz.
 * TODO(T-008/T-009): biçim (tam liste mi, ekle/çıkar mı) belirlenince REVISION_FIELDS'e taşınır;
 * apply_product_revision ve RejectionNotice etiket haritası da güncellenir.
 */
export const REVISION_FIELDS_NEXT_STEP = ["images", "links"] as const;

type ValueOf<K extends RevisionFieldKind> = K extends "codes" ? string[] : string | null;

/** Revizyona giren alanların tam değer kümesi (yayındaki ya da düzenlenmiş sürüm). */
export type RevisionValues = {
  [F in RevisionField]: ValueOf<(typeof REVISION_FIELD_KINDS)[F]>;
};

/** `changes` jsonb biçimi. Olmayan anahtar "değişmedi" demektir; onayda yalnızca gelen anahtarlar yazılır. */
export type RevisionChanges = Partial<RevisionValues>;

/** Revizyon durum kodları (şema belgesi v1). */
export const REVISION_STATUSES = [
  "draft",
  "pending",
  "approved",
  "rejected",
  "withdrawn",
  "cancelled", // yalnızca yayından kaldırmada
] as const;

export type RevisionStatus = (typeof REVISION_STATUSES)[number];

/** Açık revizyon: ürün başına en fazla bir tane. Draft açık kalır, kullanıcı devam eder. */
export const OPEN_REVISION_STATUSES = [
  "draft",
  "pending",
] as const satisfies readonly RevisionStatus[];

export type OpenRevisionStatus = (typeof OPEN_REVISION_STATUSES)[number];

/** Revizyonun kimliği ve sürümü; formda gizli alanlarda tutulur. */
export type RevisionVersion = { id: string; updated_at: string };

/**
 * Revizyon action'larının durumu. Başarılı kayıt ve gönderimde güncel revizyon sürümü döner;
 * `hasChanges` kayıtlı revizyonda en az bir değişiklik olup olmadığıdır ("İncelemeye Gönder").
 */
export type RevisionActionState = FormState & { revision?: RevisionVersion; hasChanges?: boolean };

/**
 * Yayındaki üründe olgunluk kaydının durumu. Başarıda ürünün yeni `updated_at`'i döner; form bunu
 * gizli alanda taşır, sonraki kayıt bu sürüme koşullu olur (Ö-2).
 */
export type MaturityActionState = FormState & { updatedAt?: string };
