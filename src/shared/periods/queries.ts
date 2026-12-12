import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { PERIOD_LIST_ERROR, type PeriodOption } from "./types";

type ServerSupabase = Awaited<ReturnType<typeof createClient>>;

const PERIOD_COLUMNS = "id, name, starts_on, ends_on, is_current" as const;

/**
 * Silinmemiş dönemler, en yeni başlangıç önce (`public_periods`; ziyaretçi dahil herkes okur).
 * Görünüm kolonları tiplerde `null` olabilir; eksik satır atlanır. Hata loglanır, `fail` döner.
 */
export async function listPeriods(supabase: ServerSupabase): Promise<Result<PeriodOption[]>> {
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_periods")
    .select(PERIOD_COLUMNS)
    .order("starts_on", { ascending: false });

  if (error) {
    console.error("[periods] listPeriods:", error.message);
    return fail(PERIOD_LIST_ERROR);
  }

  const periods: PeriodOption[] = [];
  for (const row of data) {
    if (!row.id || !row.name || !row.starts_on || !row.ends_on) continue;
    periods.push({
      id: row.id,
      name: row.name,
      starts_on: row.starts_on,
      ends_on: row.ends_on,
      is_current: row.is_current === true,
    });
  }
  return ok(periods);
}
