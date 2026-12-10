import type { Database } from "@/lib/database.types";
import type { FormState } from "@/shared/result";

export type ArchivedProduct = Pick<
  Database["marketplace"]["Tables"]["products"]["Row"],
  "id" | "name" | "slug" | "updated_at" | "published_at" | "maturity"
> & {
  /** Oturumdaki Program Ekibi üyesi ürünün ekibinde: karar düğmeleri pasif (PO 10 Ara). */
  is_own_team: boolean;
};

export type PublishedProduct = ArchivedProduct & {
  /** İncelemede bekleyen güncellemesi var; arşivlenirse incelemeden çekilip Taslak olarak korunur (AC-2.5.1-04). */
  has_pending_revision: boolean;
  /** Son yayın kaydı yoksa veya okunamazsa null. */
  last_published_at: string | null;
};

export type UnpublishProductAction = (state: FormState, reason: string) => Promise<FormState>;

export type ArchiveProductAction = (state: FormState) => Promise<FormState>;
