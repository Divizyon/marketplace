import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { listPeriods } from "@/shared/periods/queries";
import { fail, ok, type Result } from "@/shared/result";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** Dönem "Güncel Dönem" mi (T-173)? Dönemsiz (`null`) ürün güncel değildir. */
export async function is_current_period(
  supabase: ServerClient,
  period_id: string | null,
): Promise<Result<boolean>> {
  if (!period_id) return ok(false);
  const periods = await listPeriods(supabase);
  if (!periods.ok) return fail(periods.error);
  return ok(periods.data.some((p) => p.id === period_id && p.is_current));
}
