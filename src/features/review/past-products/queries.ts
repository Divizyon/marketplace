import "server-only";
import { createClient } from "@/lib/supabase/server";
import { listPeriods } from "@/shared/periods/queries";
import { fail, ok, type Result } from "@/shared/result";
import { listStartedSprints } from "@/shared/sprints/queries";
import { evaluatePastProductPublishChecklist } from "./checklist";
import type { PastDraftRow, PastProductFormOptions } from "./types";

export const PAST_DRAFTS_LOAD_ERROR =
  "Geçmiş dönem taslakları şu an okunamadı. Sayfayı yenileyip tekrar dene.";
export const PAST_FORM_OPTIONS_ERROR =
  "Form seçenekleri şu an yüklenemedi. Sayfayı yenileyip tekrar dene.";

const DRAFT_COLUMNS =
  "id, name, summary, description, category, platform, source, slug, sprint_id, period_id, team_id, published_at, updated_at" as const;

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
    mp.from("categories").select("code, label").order("position", { ascending: true }),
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
    categories_res.error ||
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
    categories: categories_res.data ?? [],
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
 * `product_past_periods.is_past_period = true`, `status = 'draft'`, `is_deleted = false`.
 */
export async function listPastProductDrafts(): Promise<Result<PastDraftRow[]>> {
  const supabase = await createClient();
  const mp = supabase.schema("marketplace");

  const [flags_res, teams_res, periods_res] = await Promise.all([
    mp.from("product_past_periods").select("product_id").eq("is_past_period", true),
    mp.from("teams").select("id, name, is_active"),
    listPeriods(supabase),
  ]);

  if (flags_res.error || teams_res.error || !periods_res.ok) {
    console.error("[review/past-products] listPastProductDrafts metadata error");
    return fail(PAST_DRAFTS_LOAD_ERROR);
  }

  const past_ids = (flags_res.data ?? []).map((row) => row.product_id);
  if (past_ids.length === 0) {
    return ok([]);
  }

  const { data: products, error: products_error } = await mp
    .from("products")
    .select(DRAFT_COLUMNS)
    .in("id", past_ids)
    .eq("status", "draft")
    .eq("is_deleted", false)
    .order("updated_at", { ascending: false });

  if (products_error) {
    console.error("[review/past-products] drafts:", products_error.code, products_error.message);
    return fail(PAST_DRAFTS_LOAD_ERROR);
  }

  const team_by_id = new Map((teams_res.data ?? []).map((t) => [t.id, t]));
  const period_by_id = new Map(periods_res.data.map((p) => [p.id, p]));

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
      checklist: evaluatePastProductPublishChecklist(p),
    };
  });

  return ok(rows);
}
