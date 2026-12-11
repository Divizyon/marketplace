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
import { listStartedSprints } from "@/shared/sprints/queries";
import { parseMissingInfoFilter } from "./schemas";
import {
  canAssignMaturity,
  type MaturityOption,
  type MissingInfoCounts,
  type MissingInfoListResult,
  type MissingInfoProductRow,
} from "./types";

const PRODUCT_COLUMNS = "id, name, slug, status, source, sprint_id, maturity, updated_at" as const;
const MATURITY_COLUMNS = "code, label, description" as const;

const LOAD_ERROR = "Eksik bilgili ürünler şu an yüklenemiyor.";

function toProductStatus(value: string): ProductStatus {
  return Object.hasOwn(PRODUCT_STATUS_LABELS, value) ? (value as ProductStatus) : "draft";
}

function toMaturity(value: string | null): Maturity | null {
  return value !== null && Object.hasOwn(MATURITY_LABELS, value) ? (value as Maturity) : null;
}

/**
 * Program Ekibi eksik bilgi listesi (T-085):
 * Sprint (yalnız `source = 'sprint_case'` iken `sprint_id`) veya olgunluk (`maturity`)
 * bilgisi eksik silinmemiş ürünleri döndürür.
 */
export async function listProductsWithMissingInfo(
  rawFilter?: { field?: unknown } | null,
): Promise<Result<MissingInfoListResult>> {
  await requireProgramTeam();

  const filter = parseMissingInfoFilter(rawFilter);
  const supabase = await createClient();
  const marketplace = supabase.schema("marketplace");

  const [productsRes, sprintsRes, maturityRes] = await Promise.all([
    marketplace
      .from("products")
      .select(PRODUCT_COLUMNS)
      .eq("is_deleted", false)
      .or("maturity.is.null,and(source.eq.sprint_case,sprint_id.is.null)")
      .order("updated_at", { ascending: false }),
    listStartedSprints(supabase),
    marketplace
      .from("maturity_levels")
      .select(MATURITY_COLUMNS)
      .order("position", { ascending: true }),
  ]);

  if (productsRes.error) {
    console.error("[review/missing-info] products:", productsRes.error.message);
    return fail(LOAD_ERROR);
  }

  if (maturityRes.error) {
    console.error("[review/missing-info] maturity_levels:", maturityRes.error.message);
  }

  const sprints = sprintsRes.ok ? sprintsRes.data : [];
  const sprintLabelById = new Map(sprints.map((sprint) => [sprint.id, sprint.label]));

  const maturity_levels: MaturityOption[] = (maturityRes.data ?? []).flatMap((item) => {
    const code = toMaturity(item.code);
    if (!code) return [];
    return [{ code, label: item.label, description: item.description }];
  });

  const allMissingRows: MissingInfoProductRow[] = [];
  const counts: MissingInfoCounts = { total: 0, sprint: 0, maturity: 0 };

  for (const product of productsRes.data ?? []) {
    const missing_sprint = product.source === "sprint_case" && product.sprint_id === null;
    const missing_maturity = product.maturity === null;

    if (!missing_sprint && !missing_maturity) continue;

    counts.total += 1;
    if (missing_sprint) counts.sprint += 1;
    if (missing_maturity) counts.maturity += 1;

    const sprint_label =
      product.sprint_id !== null ? (sprintLabelById.get(product.sprint_id) ?? null) : null;

    allMissingRows.push({
      id: product.id,
      name: product.name,
      slug: product.slug,
      status: toProductStatus(product.status),
      source: product.source,
      sprint_id: product.sprint_id,
      sprint_label,
      maturity: toMaturity(product.maturity),
      updated_at: product.updated_at,
      missing_sprint,
      missing_maturity,
      can_assign_maturity: canAssignMaturity(),
    });
  }

  const items = allMissingRows.filter((row) => {
    if (filter.field === "sprint") return row.missing_sprint;
    if (filter.field === "maturity") return row.missing_maturity;
    return true;
  });

  return ok({
    items,
    counts,
    filtered_count: items.length,
    sprints,
    maturity_levels,
  });
}
