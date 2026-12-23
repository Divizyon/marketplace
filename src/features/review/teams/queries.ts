import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { listPeriods } from "@/shared/periods/queries";
import { fail, ok, type Result } from "@/shared/result";
import { searchFilter } from "@/shared/ui/list-search";
import { listTeamPeriodLinks } from "./rpc";
import type { ReviewTeam, ReviewTeamsData, TeamPeriodItem } from "./types";

export const REVIEW_TEAM_LIST_ERROR = "Ekipler şu an okunamadı. Sayfayı yenileyip tekrar dene.";
const QUERY_PAGE_SIZE = 1000;

async function fetchAllRows<T>(
  fetchPage: (
    from: number,
    to: number,
  ) => PromiseLike<{
    data: T[] | null;
    error: PostgrestError | null;
  }>,
): Promise<{ data: T[]; error: PostgrestError | null }> {
  const rows: T[] = [];
  for (let from = 0; ; from += QUERY_PAGE_SIZE) {
    const { data, error } = await fetchPage(from, from + QUERY_PAGE_SIZE - 1);
    if (error) return { data: [], error };
    rows.push(...(data ?? []));
    if (!data || data.length < QUERY_PAGE_SIZE) return { data: rows, error: null };
  }
}

/**
 * Program Ekibi ekip listesi (T-089 · US-6.2.2): ekipler, `marketplace.team_periods` dönem
 * bağları ve silinmemiş ürün sayıları. `products.period_id` bu listeyle karıştırılmaz.
 */
export async function listReviewTeams(q = ""): Promise<Result<ReviewTeamsData>> {
  const supabase = await createClient();

  const mp = supabase.schema("marketplace");
  const [teams_res, links_res, products_res, periods_res] = await Promise.all([
    fetchAllRows((from, to) => {
      const teams = mp.from("teams").select("id, name, is_active, squad_id, updated_at");
      return (q ? teams.or(searchFilter(q, { text: ["name"] })) : teams)
        .order("id")
        .range(from, to);
    }),
    listTeamPeriodLinks(supabase),
    fetchAllRows((from, to) =>
      mp.from("products").select("team_id, is_deleted").order("id").range(from, to),
    ),
    listPeriods(supabase),
  ]);

  if (teams_res.error) {
    console.error("[review/teams] teams:", teams_res.error.code, teams_res.error.message);
    return fail(REVIEW_TEAM_LIST_ERROR);
  }
  if (links_res.error) {
    console.error("[review/teams] team_periods:", links_res.error.code, links_res.error.message);
    return fail(REVIEW_TEAM_LIST_ERROR);
  }
  if (products_res.error) {
    console.error("[review/teams] products:", products_res.error.code, products_res.error.message);
    return fail(REVIEW_TEAM_LIST_ERROR);
  }
  if (!periods_res.ok) {
    return fail(REVIEW_TEAM_LIST_ERROR);
  }

  const periods = periods_res.data;
  const period_by_id = new Map(periods.map((p) => [p.id, p]));

  const periods_by_team = new Map<string, TeamPeriodItem[]>();
  for (const link of links_res.data ?? []) {
    const period = period_by_id.get(link.period_id);
    if (!period) continue;
    const list = periods_by_team.get(link.team_id) ?? [];
    list.push({ id: period.id, name: period.name });
    periods_by_team.set(link.team_id, list);
  }

  const product_count_by_team = new Map<string, number>();
  const teams_with_any_product = new Set<string>();
  for (const row of products_res.data ?? []) {
    if (!row.team_id) continue;
    teams_with_any_product.add(row.team_id);
    if (!row.is_deleted) {
      product_count_by_team.set(row.team_id, (product_count_by_team.get(row.team_id) ?? 0) + 1);
    }
  }

  const teams: ReviewTeam[] = (teams_res.data ?? [])
    .map((team) => ({
      id: team.id,
      name: team.name,
      is_active: team.is_active,
      squad_id: team.squad_id,
      periods: periods_by_team.get(team.id) ?? [],
      product_count: product_count_by_team.get(team.id) ?? 0,
      has_any_products: teams_with_any_product.has(team.id),
      updated_at: team.updated_at,
    }))
    .sort((a, b) => {
      if (a.is_active !== b.is_active) return a.is_active ? -1 : 1;
      return a.name.localeCompare(b.name, "tr");
    });

  return ok({ teams, periods });
}
