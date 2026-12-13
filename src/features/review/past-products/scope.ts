import "server-only";
import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export const E6_SCOPE_REQUIRED_ERROR =
  "Bu işlem yalnızca geçmiş dönem veya pasif ekipli ürünlerde yapılabilir.";
export const PAST_PERIOD_SCOPE_REQUIRED_ERROR =
  "Bu işlem yalnızca geçmiş dönem ürünlerinde yapılabilir.";

export type ProductE6Scope =
  | {
      ok: true;
      status: string;
      is_past_period: boolean;
      is_passive_team: boolean;
      is_program_managed: boolean;
    }
  | { ok: false; reason: "not_found" | "error" };

/**
 * Hedef ürünün E6 yönetim kapsamını sunucuda doğrular:
 * - `is_past_period`: `product_past_periods.is_past_period = true`
 * - `is_passive_team`: bağlı ekibin `teams.is_active = false`
 * - `is_program_managed`: `is_past_period || is_passive_team`
 */
export async function checkProductE6Scope(
  supabase: ServerClient,
  product_id: string,
): Promise<ProductE6Scope> {
  const mp = supabase.schema("marketplace");
  const [product_res, flag_res] = await Promise.all([
    mp.from("products").select("status, is_deleted, team_id").eq("id", product_id).maybeSingle(),
    mp
      .from("product_past_periods")
      .select("is_past_period")
      .eq("product_id", product_id)
      .maybeSingle(),
  ]);

  if (product_res.error || flag_res.error) {
    return { ok: false, reason: "error" };
  }
  if (!product_res.data || product_res.data.is_deleted) {
    return { ok: false, reason: "not_found" };
  }

  let is_passive_team = false;
  if (product_res.data.team_id) {
    const team_res = await mp
      .from("teams")
      .select("is_active")
      .eq("id", product_res.data.team_id)
      .maybeSingle();
    if (team_res.error) return { ok: false, reason: "error" };
    is_passive_team = team_res.data ? !team_res.data.is_active : false;
  }

  const is_past_period = flag_res.data?.is_past_period === true;
  return {
    ok: true,
    status: product_res.data.status,
    is_past_period,
    is_passive_team,
    is_program_managed: is_past_period || is_passive_team,
  };
}
