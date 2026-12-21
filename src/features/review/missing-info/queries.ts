import "server-only";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import {
  MATURITY_LABELS,
  PRODUCT_STATUS_LABELS,
  type Maturity,
  type ProductStatus,
} from "@/shared/product-status";
import { fail, ok, type Result } from "@/shared/result";
import { searchFilter } from "@/shared/ui/list-search";
import { listPeriods } from "@/shared/periods/queries";
import { listStartedSprints } from "@/shared/sprints/queries";
import { SPRINT_SOURCE } from "@/shared/product-rules/submission-checklist";
import { parseMissingInfoFilter } from "./schemas";
import {
  canAssignMaturity,
  isSprintMissing,
  type MaturityOption,
  type MissingInfoCounts,
  type MissingInfoListResult,
  type MissingInfoProductRow,
  type TeamOption,
} from "./types";

const PRODUCT_COLUMNS =
  "id, name, slug, status, source, team_id, sprint_id, period_id, maturity, updated_at" as const;
const TEAM_COLUMNS = "id, name, is_active" as const;
const MATURITY_COLUMNS = "code, label, description" as const;

/**
 * Aday satırlar için sunucu filtresi. Kesin karar döngüdeki `isSprintMissing` ile verilir (T-169); sprint
 * koşulu aynı sabitten (`SPRINT_SOURCE`) kurulur.
 */
const MISSING_INFO_OR_FILTER = [
  "team_id.is.null",
  "period_id.is.null",
  "maturity.is.null",
  `and(source.eq.${SPRINT_SOURCE},sprint_id.is.null)`,
].join(",");

const LOAD_ERROR = "Eksik bilgili ürünler şu an yüklenemiyor.";

function toProductStatus(value: string): ProductStatus {
  return Object.hasOwn(PRODUCT_STATUS_LABELS, value) ? (value as ProductStatus) : "draft";
}

function toMaturity(value: string | null): Maturity | null {
  return value !== null && Object.hasOwn(MATURITY_LABELS, value) ? (value as Maturity) : null;
}

/**
 * Program Ekibi eksik bilgi listesi (T-085):
 * Ekip (`team_id`), sprint (yalnız `source = 'sprint_case'` iken `sprint_id`) veya olgunluk
 * (`maturity`) bilgisi eksik silinmemiş ürünleri döndürür. Dönemi (`period_id`) boş ürünler de
 * listeye düşer (T-092 · AC-6.3.1-02); dönem tek ürün için inceleme sayfasından atanır.
 * Aktif ve pasif ekiplerin tamamı `is_active` bilgisiyle birlikte döner.
 */
export async function listProductsWithMissingInfo(
  rawFilter?: { field?: unknown; q?: unknown } | null,
): Promise<Result<MissingInfoListResult>> {
  await requireProgramTeam();

  const filter = parseMissingInfoFilter(rawFilter);
  const supabase = await createClient();
  const marketplace = supabase.schema("marketplace");

  const missing = marketplace
    .from("products")
    .select(PRODUCT_COLUMNS)
    .eq("is_deleted", false)
    .or(MISSING_INFO_OR_FILTER);
  // İkinci `or` birincisiyle VE'lenir (PostgREST aynı adlı parametreleri birleştirir).
  const searched = filter.q
    ? missing.or(searchFilter(filter.q, { text: ["name"], ascii: ["slug"] }))
    : missing;

  const [productsRes, teamsRes, sprintsRes, maturityRes, periodsRes] = await Promise.all([
    searched.order("updated_at", { ascending: false }),
    marketplace
      .from("teams")
      .select(TEAM_COLUMNS)
      .order("is_active", { ascending: false })
      .order("name", { ascending: true }),
    listStartedSprints(supabase),
    marketplace
      .from("maturity_levels")
      .select(MATURITY_COLUMNS)
      .order("position", { ascending: true }),
    listPeriods(supabase),
  ]);

  if (productsRes.error) {
    console.error("[review/missing-info] products:", productsRes.error.message);
    return fail(LOAD_ERROR);
  }

  if (teamsRes.error) {
    console.error("[review/missing-info] teams:", teamsRes.error.message);
    return fail(LOAD_ERROR);
  }

  if (maturityRes.error) {
    console.error("[review/missing-info] maturity_levels:", maturityRes.error.message);
  }

  const teams: TeamOption[] = (teamsRes.data ?? []).map((team) => ({
    id: team.id,
    name: team.name,
    is_active: team.is_active,
  }));
  const teamsById = new Map(teams.map((team) => [team.id, team]));

  const sprints = sprintsRes.ok ? sprintsRes.data : [];
  const sprintLabelById = new Map(sprints.map((sprint) => [sprint.id, sprint.label]));

  // Dönem listesi yalnızca ad içindir: okunamazsa liste çalışır, ad "—" görünür (listPeriods loglar).
  const periods = periodsRes.ok ? periodsRes.data : [];
  const periodNameById = new Map(periods.map((period) => [period.id, period.name]));

  const maturity_levels: MaturityOption[] = (maturityRes.data ?? []).flatMap((item) => {
    const code = toMaturity(item.code);
    if (!code) return [];
    return [{ code, label: item.label, description: item.description }];
  });

  const allMissingRows: MissingInfoProductRow[] = [];
  const counts: MissingInfoCounts = { total: 0, team: 0, sprint: 0, period: 0, maturity: 0 };

  for (const product of productsRes.data ?? []) {
    const missing_team = product.team_id === null;
    const missing_sprint = isSprintMissing(product.source, product.sprint_id);
    const missing_period = product.period_id === null;
    const missing_maturity = product.maturity === null;

    if (!missing_team && !missing_sprint && !missing_period && !missing_maturity) continue;

    counts.total += 1;
    if (missing_team) counts.team += 1;
    if (missing_sprint) counts.sprint += 1;
    if (missing_period) counts.period += 1;
    if (missing_maturity) counts.maturity += 1;

    const team = product.team_id ? (teamsById.get(product.team_id) ?? null) : null;
    const sprint_label =
      product.sprint_id !== null ? (sprintLabelById.get(product.sprint_id) ?? null) : null;

    allMissingRows.push({
      id: product.id,
      name: product.name,
      slug: product.slug,
      status: toProductStatus(product.status),
      source: product.source,
      team_id: product.team_id,
      team_name: team?.name ?? null,
      team_is_active: team ? team.is_active : null,
      sprint_id: product.sprint_id,
      sprint_label,
      period_id: product.period_id,
      period_name:
        product.period_id !== null ? (periodNameById.get(product.period_id) ?? null) : null,
      maturity: toMaturity(product.maturity),
      updated_at: product.updated_at,
      missing_team,
      missing_sprint,
      missing_period,
      missing_maturity,
      can_assign_maturity: canAssignMaturity(team),
    });
  }

  const items = allMissingRows.filter((row) => {
    if (filter.field === "team") return row.missing_team;
    if (filter.field === "sprint") return row.missing_sprint;
    if (filter.field === "period") return row.missing_period;
    if (filter.field === "maturity") return row.missing_maturity;
    return true;
  });

  return ok({
    items,
    counts,
    filtered_count: items.length,
    teams,
    sprints,
    periods,
    maturity_levels,
  });
}
