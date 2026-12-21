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
import { listPeriods } from "@/shared/periods/queries";
import { listStartedSprints } from "@/shared/sprints/queries";
import {
  countMissingInfoFlags,
  hasAssignableMissingInfo,
} from "@/shared/product-rules/missing-info";
import { loadMissingInfoProducts } from "@/shared/product-rules/missing-info.server";
import { parseMissingInfoFilter } from "./schemas";
import {
  canAssignMaturity,
  type MaturityOption,
  type MissingInfoListResult,
  type MissingInfoProductRow,
  type TeamOption,
} from "./types";

const TEAM_COLUMNS = "id, name, is_active" as const;
const MATURITY_COLUMNS = "code, label, description" as const;

const LOAD_ERROR = "Eksik bilgili ürünler şu an yüklenemiyor.";

function toProductStatus(value: string): ProductStatus {
  return Object.hasOwn(PRODUCT_STATUS_LABELS, value) ? (value as ProductStatus) : "draft";
}

function toMaturity(value: string | null): Maturity | null {
  return value !== null && Object.hasOwn(MATURITY_LABELS, value) ? (value as Maturity) : null;
}

/**
 * Program Ekibi eksik bilgi listesi (T-085, T-172):
 * Eksik türü, kapsam ve sayım ortak tanımdan gelir (`shared/product-rules/missing-info`); /stats kartı
 * ve inceleme paneli sayaçları aynı sayıları gösterir. Ekip, sprint, dönem ve olgunluk "Ata" ile
 * doldurulur; kategori, kapak ve açıklama eksikleri yalnız listelenir. Arama (`q`) varsa sayaçlar
 * aramaya uyan ürünlerden hesaplanır. Aktif ve pasif ekiplerin tamamı `is_active` ile döner.
 */
export async function listProductsWithMissingInfo(
  rawFilter?: { field?: unknown; q?: unknown } | null,
): Promise<Result<MissingInfoListResult>> {
  await requireProgramTeam();

  const filter = parseMissingInfoFilter(rawFilter);
  const supabase = await createClient();
  const marketplace = supabase.schema("marketplace");

  const [productsRes, teamsRes, sprintsRes, maturityRes, periodsRes] = await Promise.all([
    filter.q ? loadMissingInfoProducts({ supabase, q: filter.q }) : loadMissingInfoProducts(),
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

  if (!productsRes.ok) return fail(LOAD_ERROR);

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

  const allMissingRows: MissingInfoProductRow[] = productsRes.data.map((product) => {
    const team = product.team_id ? (teamsById.get(product.team_id) ?? null) : null;
    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      status: toProductStatus(product.status),
      source: product.source,
      team_id: product.team_id,
      team_name: team?.name ?? null,
      team_is_active: team ? team.is_active : null,
      sprint_id: product.sprint_id,
      sprint_label:
        product.sprint_id !== null ? (sprintLabelById.get(product.sprint_id) ?? null) : null,
      period_id: product.period_id,
      period_name:
        product.period_id !== null ? (periodNameById.get(product.period_id) ?? null) : null,
      maturity: toMaturity(product.maturity),
      updated_at: product.updated_at,
      missing_team: product.missing.team,
      missing_sprint: product.missing.sprint,
      missing_period: product.missing.period,
      missing_maturity: product.missing.maturity,
      missing_category: product.missing.category,
      missing_cover: product.missing.cover,
      missing_description: product.missing.description,
      can_assign: hasAssignableMissingInfo(product.missing),
      can_assign_maturity: canAssignMaturity(team),
    };
  });

  const counts = countMissingInfoFlags(productsRes.data.map((product) => product.missing));
  const field = filter.field;
  const items = field
    ? allMissingRows.filter((_, index) => productsRes.data[index].missing[field])
    : allMissingRows;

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
