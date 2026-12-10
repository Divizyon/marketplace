/**
 * Revizyon durum kodları ve action tipleri (T-006).
 *
 * Ad kümesi (`REVISION_FIELDS`) ve değer tipleri `shared/revision/revision-fields.ts`'tedir: inceleme
 * tarafı da aynı kümeyi kullanır (T-058).
 */

import type { FormState } from "@/shared/result";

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
