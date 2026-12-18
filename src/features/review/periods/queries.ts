import "server-only";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import type { ReviewPeriod } from "./types";

export const REVIEW_PERIOD_LIST_ERROR = "Dönemler şu an okunamadı. Sayfayı yenileyip tekrar dene.";

/**
 * Program Ekibi dönem listesi (`list_periods()`): silinmemiş dönemler, `starts_on` azalan, ürün
 * sayısı ve sürümle. Yetkiyi fonksiyon denetler (`periods.read`); çağıran önce
 * `requireProgramTeam` ile oturumu ve rolü doğrular.
 */
export async function listReviewPeriods(): Promise<Result<ReviewPeriod[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.schema("marketplace").rpc("list_periods");

  if (error) {
    console.error("[review/periods] list_periods:", error.code, error.message);
    return fail(REVIEW_PERIOD_LIST_ERROR);
  }

  return ok(
    data.map((row) => ({
      id: row.id,
      name: row.name,
      starts_on: row.starts_on,
      ends_on: row.ends_on,
      is_current: row.is_current,
      product_count: row.product_count,
      updated_at: row.updated_at,
    })),
  );
}
