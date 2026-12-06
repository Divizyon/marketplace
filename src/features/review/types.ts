import type { Database } from "@/lib/database.types";
import type { FormState } from "@/shared/result";

export type PublishedProduct = Pick<
  Database["marketplace"]["Tables"]["products"]["Row"],
  "id" | "name" | "slug" | "updated_at" | "published_at"
>;

export type UnpublishProductAction = (state: FormState, reason: string) => Promise<FormState>;
