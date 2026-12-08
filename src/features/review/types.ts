import type { Database } from "@/lib/database.types";
import type { FormState } from "@/shared/result";

export type PublishedProduct = Pick<
  Database["marketplace"]["Tables"]["products"]["Row"],
  "id" | "name" | "slug" | "updated_at" | "published_at"
> & {
  /** Güncel yayın tarih-saati: son `published` kaydı (T-026). Okunamazsa ya da yoksa `null`. */
  last_published_at: string | null;
};

export type UnpublishProductAction = (state: FormState, reason: string) => Promise<FormState>;
