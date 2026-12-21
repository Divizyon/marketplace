import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { listPeriods } from "@/shared/periods/queries";
import { PRODUCT_STATUS_LABELS, type ProductStatus } from "@/shared/product-status";
import { listUnitCategories } from "@/shared/units/server";
import { fail, ok, type Result } from "@/shared/result";
import { searchFilter } from "@/shared/ui/list-search";
import { listStartedSprints } from "@/shared/sprints/queries";
import { evaluatePastProductPublishChecklist } from "./checklist";
import { buildProductHistorySummary } from "@/shared/activity-log/history";
import { listPastPeriodProductIdsRpc } from "./rpc";
import { E6_SCOPE_REQUIRED_ERROR, checkProductE6Scope } from "./scope";
import type {
  ManagedProductRow,
  PastDraftRow,
  PastProductEditData,
  PastProductFormOptions,
  PastProductInput,
  ProductHistorySummary,
} from "./types";

/** Ürün adı ve slug araması (Türkçe uyumlu, sunucuda). */
const SEARCH_COLUMNS = { text: ["name"], ascii: ["slug"] } as const;

export const PAST_DRAFTS_LOAD_ERROR =
  "Geçmiş dönem taslakları şu an okunamadı. Sayfayı yenileyip tekrar dene.";
export const PAST_PRODUCTS_PERMISSION_ERROR =
  "Bu listeyi görmek için Program Ekibi geçmiş dönem ürün yetkisi gerekli.";
export const PAST_FORM_OPTIONS_ERROR =
  "Form seçenekleri şu an yüklenemedi. Sayfayı yenileyip tekrar dene.";
export const PAST_PRODUCT_NOT_FOUND = "Ürün bulunamadı.";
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

/** Geçmiş dönem bayrağı RPC hatası: `42501` yetki mesajı, diğerleri genel okuma hatası. */
function pastPeriodFlagsError(error: PostgrestError | null): string {
  return error?.code === "42501" ? PAST_PRODUCTS_PERMISSION_ERROR : PAST_DRAFTS_LOAD_ERROR;
}

function toProductStatus(value: string): ProductStatus {
  return Object.hasOwn(PRODUCT_STATUS_LABELS, value) ? (value as ProductStatus) : "draft";
}

const EDIT_COLUMNS =
  "id, name, summary, description, category, platform, source, slug, partner_id, support_email, maturity, video_url, sprint_id, period_id, team_id, status, unpublish_reason, updated_at, is_deleted" as const;

const DRAFT_COLUMNS =
  "id, name, summary, description, category, platform, source, slug, sprint_id, period_id, team_id, published_at, updated_at" as const;

/**
 * Kategori kodu → birim (T-157): yayımlama listesinde platform yalnız Yazılım'da zorunludur.
 * Sözlük okunamazsa boş: her kategori Yazılım sayılır (en sıkı kural).
 */
export async function loadCategoryUnits(): Promise<ReadonlyMap<string, string | null>> {
  const categories = await listUnitCategories();
  return new Map(categories.ok ? categories.data.map((c) => [c.code, c.unit]) : []);
}

/** Geçmiş dönem ürünü formu için sözlükler, dönemler (T-093), ekipler (pasif dahil) ve sprintler. */
export async function loadPastProductFormOptions(): Promise<Result<PastProductFormOptions>> {
  const supabase = await createClient();
  const mp = supabase.schema("marketplace");

  const [
    categories_res,
    platforms_res,
    sources_res,
    maturity_res,
    tech_res,
    partners_res,
    teams_res,
    periods_res,
    sprints_res,
  ] = await Promise.all([
    // Birimli kategori sözlüğü (T-145): pasifler de gelir, form süzer.
    listUnitCategories(),
    mp.from("platforms").select("code, label").order("position", { ascending: true }),
    mp.from("sources").select("code, label").order("position", { ascending: true }),
    mp
      .from("maturity_levels")
      .select("code, label, description")
      .order("position", { ascending: true }),
    mp.from("technologies").select("code, label").order("position", { ascending: true }),
    mp.from("partners").select("id, name").order("name", { ascending: true }),
    mp
      .from("teams")
      .select("id, name, is_active")
      .order("is_active", { ascending: false })
      .order("name", { ascending: true }),
    listPeriods(supabase),
    listStartedSprints(supabase),
  ]);

  if (
    !categories_res.ok ||
    platforms_res.error ||
    sources_res.error ||
    maturity_res.error ||
    tech_res.error ||
    partners_res.error ||
    teams_res.error ||
    !periods_res.ok
  ) {
    console.error("[review/past-products] form options load error");
    return fail(PAST_FORM_OPTIONS_ERROR);
  }

  return ok({
    categories: categories_res.data,
    platforms: platforms_res.data ?? [],
    sources: sources_res.data ?? [],
    maturity_levels: maturity_res.data ?? [],
    technologies: tech_res.data ?? [],
    partners: partners_res.data ?? [],
    teams: teams_res.data ?? [],
    periods: periods_res.data,
    sprints: sprints_res.ok ? sprints_res.data : [],
  });
}

/**
 * Yayımlanmamış geçmiş dönem ürün taslakları (T-086 · AC-6.1.1-04/06).
 * `list_past_period_product_ids` RPC'si (`is_past_period = true`), `status = 'draft'`, `is_deleted = false`.
 */
export async function listPastProductDrafts(q = ""): Promise<Result<PastDraftRow[]>> {
  const supabase = await createClient();
  const mp = supabase.schema("marketplace");

  const [flags_res, teams_res, periods_res] = await Promise.all([
    listPastPeriodProductIdsRpc(supabase),
    fetchAllRows((from, to) =>
      mp.from("teams").select("id, name, is_active").order("id").range(from, to),
    ),
    listPeriods(supabase),
  ]);

  if (flags_res.error) {
    console.error(
      "[review/past-products] drafts flags:",
      flags_res.error.code,
      flags_res.error.hint,
    );
    return fail(pastPeriodFlagsError(flags_res.error));
  }
  if (teams_res.error || !periods_res.ok) {
    console.error("[review/past-products] listPastProductDrafts metadata error");
    return fail(PAST_DRAFTS_LOAD_ERROR);
  }

  const past_ids = flags_res.data ?? [];
  if (past_ids.length === 0) {
    return ok([]);
  }

  const { data: products, error: products_error } = await fetchAllRows((from, to) => {
    const drafts = mp
      .from("products")
      .select(DRAFT_COLUMNS)
      .in("id", past_ids)
      .eq("status", "draft")
      .eq("is_deleted", false);
    return (q ? drafts.or(searchFilter(q, SEARCH_COLUMNS)) : drafts)
      .order("updated_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to);
  });

  if (products_error) {
    console.error("[review/past-products] drafts:", products_error.code, products_error.message);
    return fail(PAST_DRAFTS_LOAD_ERROR);
  }

  const team_by_id = new Map((teams_res.data ?? []).map((t) => [t.id, t]));
  const period_by_id = new Map(periods_res.data.map((p) => [p.id, p]));
  const units = await loadCategoryUnits();

  const rows: PastDraftRow[] = (products ?? []).map((p) => {
    const team = p.team_id ? team_by_id.get(p.team_id) : undefined;
    const period = p.period_id ? period_by_id.get(p.period_id) : undefined;
    return {
      id: p.id,
      name: p.name ?? "(Adsız taslak)",
      summary: p.summary,
      description: p.description,
      category: p.category,
      platform: p.platform,
      source: p.source,
      slug: p.slug,
      sprint_id: p.sprint_id,
      period_id: p.period_id,
      period_name: period?.name ?? null,
      team_id: p.team_id,
      team_name: team?.name ?? null,
      team_is_active: team ? team.is_active : null,
      published_at: p.published_at,
      updated_at: p.updated_at,
      checklist: evaluatePastProductPublishChecklist(p, units.get(p.category ?? "")),
    };
  });

  return ok(rows);
}

/**
 * Program Ekibi "Yönettiğim Ürünler" listesi (T-088 · AC-6.2.1-01/02):
 * Ekibi pasif (`teams.is_active = false`) veya geçmiş dönem işaretli (`is_past_period = true`)
 * yayımlanmış / yayından kaldırılmış / arşivlenmiş silinmemiş ürünleri döndürür.
 * (Taslaklar `listPastProductDrafts` ile ayrı listede kalır.)
 */
export async function listManagedProducts(q = ""): Promise<Result<ManagedProductRow[]>> {
  const supabase = await createClient();
  const mp = supabase.schema("marketplace");

  const [flags_res, teams_res, periods_res] = await Promise.all([
    listPastPeriodProductIdsRpc(supabase),
    fetchAllRows((from, to) =>
      mp.from("teams").select("id, name, is_active").order("id").range(from, to),
    ),
    listPeriods(supabase),
  ]);

  if (flags_res.error) {
    console.error(
      "[review/past-products] managed flags:",
      flags_res.error.code,
      flags_res.error.hint,
    );
    return fail(pastPeriodFlagsError(flags_res.error));
  }
  if (teams_res.error || !periods_res.ok) {
    console.error("[review/past-products] listManagedProducts metadata error");
    return fail(PAST_DRAFTS_LOAD_ERROR);
  }

  const past_id_set = new Set(flags_res.data ?? []);
  const team_by_id = new Map((teams_res.data ?? []).map((t) => [t.id, t]));
  const passive_team_ids = new Set(
    (teams_res.data ?? []).filter((t) => !t.is_active).map((t) => t.id),
  );
  const period_by_id = new Map(periods_res.data.map((p) => [p.id, p]));

  const { data: products, error } = await fetchAllRows((from, to) => {
    const managed = mp
      .from("products")
      .select("id, name, status, period_id, team_id, updated_at")
      .eq("is_deleted", false)
      .neq("status", "draft");
    return (q ? managed.or(searchFilter(q, SEARCH_COLUMNS)) : managed)
      .order("updated_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to);
  });

  if (error) {
    console.error("[review/past-products] listManagedProducts:", error.code, error.message);
    return fail(PAST_DRAFTS_LOAD_ERROR);
  }

  const managed: ManagedProductRow[] = [];
  for (const p of products ?? []) {
    const is_past = past_id_set.has(p.id);
    const is_passive_team = p.team_id !== null && passive_team_ids.has(p.team_id);
    if (!is_past && !is_passive_team) continue;

    const team = p.team_id ? team_by_id.get(p.team_id) : undefined;
    const period = p.period_id ? period_by_id.get(p.period_id) : undefined;
    managed.push({
      id: p.id,
      name: p.name ?? "(Adsız ürün)",
      status: toProductStatus(p.status),
      period_name: period?.name ?? null,
      team_name: team?.name ?? null,
      team_is_active: team ? team.is_active : null,
      is_past_period: is_past,
      updated_at: p.updated_at,
    });
  }

  return ok(managed);
}

/** Salt okunur, alan bazlı ürün işlem geçmişi (T-088 · AC-6.2.1-03/04; yalnız Program Ekibi). */
export async function loadProductChangeHistory(product_id: string): Promise<ProductHistorySummary> {
  const supabase = await createClient();
  const { data: logs, error } = await supabase
    .schema("marketplace")
    .from("activity_log")
    .select("id, action, actor_id, details, created_at")
    .eq("product_id", product_id)
    .order("id", { ascending: false });

  if (error || !logs || logs.length === 0) {
    if (error) console.error("[review/past-products] activity_log:", error.code, error.message);
    return { created_by: null, last_edited_by: null, entries: [] };
  }

  const actor_ids = [...new Set(logs.map((row) => row.actor_id))];
  const actor_names = new Map<string, string>();

  const { data: users, error: users_error } = await supabase
    .schema("ortak")
    .from("users")
    .select("id, name, surname")
    .in("id", actor_ids);

  if (users_error) {
    console.error("[review/past-products] ortak.users:", users_error.message);
  } else {
    for (const u of users ?? []) {
      const full = `${u.name ?? ""} ${u.surname ?? ""}`.trim();
      if (full) actor_names.set(u.id, full);
    }
  }

  return buildProductHistorySummary(logs, actor_names);
}

/** Program Ekibinin yönettiği ürünü düzenleme ve yaşam döngüsü işlemleri için okur (T-087, T-088). */
export async function loadPastProductForEdit(
  product_id: string,
): Promise<Result<PastProductEditData>> {
  const supabase = await createClient();
  const mp = supabase.schema("marketplace");

  const [scope, product_res, tech_res, revision_res, options_res, history] = await Promise.all([
    checkProductE6Scope(supabase, product_id),
    mp.from("products").select(EDIT_COLUMNS).eq("id", product_id).maybeSingle(),
    mp.from("product_technologies").select("technology_code").eq("product_id", product_id),
    mp
      .from("product_revisions")
      .select("id")
      .eq("product_id", product_id)
      .eq("status", "pending")
      .limit(1),
    loadPastProductFormOptions(),
    loadProductChangeHistory(product_id),
  ]);

  if (!scope.ok) {
    return fail(scope.reason === "not_found" ? PAST_PRODUCT_NOT_FOUND : PAST_FORM_OPTIONS_ERROR);
  }
  if (!scope.is_program_managed) {
    return fail(E6_SCOPE_REQUIRED_ERROR);
  }

  if (product_res.error || tech_res.error || !options_res.ok) {
    console.error("[review/past-products] loadPastProductForEdit error");
    return fail(PAST_FORM_OPTIONS_ERROR);
  }

  const p = product_res.data;
  if (!p || p.is_deleted) {
    return fail(PAST_PRODUCT_NOT_FOUND);
  }

  const values: PastProductInput = {
    name: p.name ?? "",
    summary: p.summary,
    description: p.description,
    category: p.category,
    platform: p.platform,
    source: p.source,
    slug: p.slug,
    partner_id: p.partner_id,
    support_email: p.support_email,
    maturity: p.maturity,
    video_url: p.video_url,
    technologies: (tech_res.data ?? []).map((t) => t.technology_code),
    sprint_id: p.sprint_id,
    period_id: p.period_id,
    team_id: p.team_id,
  };

  const linked_team = p.team_id
    ? options_res.data.teams.find((t) => t.id === p.team_id)
    : undefined;

  if (revision_res.error) {
    console.error(
      "[review/past-products] loadPastProductForEdit pending revision:",
      revision_res.error.message,
    );
  }

  return ok({
    id: p.id,
    status: toProductStatus(p.status),
    updated_at: p.updated_at,
    unpublish_reason: p.unpublish_reason,
    has_pending_revision: (revision_res.data?.length ?? 0) > 0,
    is_past_period: scope.is_past_period,
    team_is_active: linked_team ? linked_team.is_active : null,
    values,
    checklist: evaluatePastProductPublishChecklist(
      values,
      options_res.data.categories.find((c) => c.code === values.category)?.unit,
    ),
    options: options_res.data,
    history,
  });
}
