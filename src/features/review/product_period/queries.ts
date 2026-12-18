import "server-only";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { listPeriods } from "@/shared/periods/queries";
import type { PeriodOption } from "@/shared/periods/types";
import { fail, ok, type Result } from "@/shared/result";
import { PERIOD_MESSAGES } from "./messages";

export type ProductPeriodAssignment = {
  /** Ürünün dönemi; dönemsizse `null`. */
  period_id: string | null;
  /** Koşullu yazımın sürümü (`set_product_period` · `p_expected_updated_at`). */
  updated_at: string;
  /** Silinmemiş dönemler, en yeni başlangıç önce. */
  periods: PeriodOption[];
};

/**
 * Program Ekibi'nin dönem formu için ürünün dönemi, sürümü ve dönem listesi (T-092 · AC-6.3.1-03).
 * Oturumla okunur (RLS). Ürün yok ya da silinmişse `null`. Hata loglanır, `fail` döner.
 */
export async function get_product_period_assignment(
  product_id: string,
): Promise<Result<ProductPeriodAssignment | null>> {
  await requireProgramTeam();
  const supabase = await createClient();
  const [product, periods] = await Promise.all([
    supabase
      .schema("marketplace")
      .from("products")
      .select("period_id, updated_at")
      .eq("id", product_id)
      .eq("is_deleted", false)
      .maybeSingle(),
    listPeriods(supabase),
  ]);

  if (product.error) {
    console.error("[review] ürün dönemi okuma:", product.error.message);
    return fail(PERIOD_MESSAGES.read_failed);
  }
  if (!periods.ok) return fail(periods.error);
  if (!product.data) return ok(null);
  return ok({
    period_id: product.data.period_id,
    updated_at: product.data.updated_at,
    periods: periods.data,
  });
}
