import "server-only";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { buildProductHistorySummary } from "./history";
import { getProductActivityLogRpc } from "./rpc";
import type { ActivityLogLookup, ProductActivityLogRow, ProductHistoryPage } from "./types";

export const DEFAULT_ACTIVITY_LOG_PAGE_SIZE = 20;
const MAX_ACTIVITY_LOG_PAGE_SIZE = 99;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const ACTIVITY_LOG_FORBIDDEN_ERROR = "Bu ürünün işlem geçmişine erişim yetkiniz yok.";
export const ACTIVITY_LOG_LOAD_ERROR =
  "İşlem geçmişi şu an okunamadı. Sayfayı yenileyip tekrar dene.";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function addIfUuid(target: Set<string>, value: unknown) {
  if (typeof value === "string" && UUID_PATTERN.test(value)) target.add(value);
}

function addIfPositiveInt(target: Set<number>, value: unknown) {
  const num = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (Number.isSafeInteger(num) && num > 0) target.add(num);
}

function collectReferences(rows: ProductActivityLogRow[]) {
  const userIds = new Set<string>();
  const guestIds = new Set<string>();
  const teamIds = new Set<string>();
  const periodIds = new Set<string>();
  const partnerIds = new Set<string>();
  const sprintIds = new Set<number>();

  let needsRoles = false;
  let needsCategories = false;
  let needsPlatforms = false;
  let needsSources = false;
  let needsTechnologies = false;
  let needsMaturity = false;

  const inspectField = (field: string, val: unknown) => {
    if (field === "team_id" || field === "team") addIfUuid(teamIds, val);
    else if (field === "period_id" || field === "period") addIfUuid(periodIds, val);
    else if (field === "partner_id") addIfUuid(partnerIds, val);
    else if (field === "sprint_id" || field === "sprint") addIfPositiveInt(sprintIds, val);
    else if (field === "project_role") needsRoles = true;
    else if (field === "category") needsCategories = true;
    else if (field === "platform" || field === "platforms") needsPlatforms = true;
    else if (field === "source") needsSources = true;
    else if (field === "technologies") needsTechnologies = true;
    else if (field === "maturity") needsMaturity = true;
  };

  for (const row of rows) {
    if (!isRecord(row.details)) continue;
    const d = row.details;

    addIfUuid(userIds, d.user_id);
    addIfUuid(userIds, d.previous_owner_id);
    addIfUuid(userIds, d.new_owner_id);
    addIfUuid(guestIds, d.guest_id);

    if (
      row.action === "member_added" ||
      row.action === "member_removed" ||
      row.action === "member_left" ||
      row.action === "member_role_changed" ||
      row.action === "guest_member_added" ||
      row.action === "guest_member_updated" ||
      row.action === "guest_member_removed"
    ) {
      needsRoles = true;
    }

    if (Array.isArray(d.changes)) {
      for (const item of d.changes) {
        if (!isRecord(item) || typeof item.field !== "string") continue;
        inspectField(item.field, item.from);
        inspectField(item.field, item.to);
      }
    } else if ("from" in d && "to" in d) {
      const field = row.action.replace(/_changed$/, "");
      inspectField(field, d.from);
      inspectField(field, d.to);
    }
  }

  return {
    userIds: [...userIds],
    guestIds: [...guestIds],
    teamIds: [...teamIds],
    periodIds: [...periodIds],
    partnerIds: [...partnerIds],
    sprintIds: [...sprintIds],
    needsRoles,
    needsCategories,
    needsPlatforms,
    needsSources,
    needsTechnologies,
    needsMaturity,
  };
}

async function resolveLookups(
  supabase: ServerClient,
  product_id: string,
  rows: ProductActivityLogRow[],
): Promise<ActivityLogLookup> {
  const refs = collectReferences(rows);
  const mp = supabase.schema("marketplace");
  const ortak = supabase.schema("ortak");
  const lookup: ActivityLogLookup = {};

  const tasks: Promise<void>[] = [];

  if (refs.userIds.length > 0) {
    tasks.push(
      Promise.resolve(ortak.from("users").select("id, name, surname").in("id", refs.userIds)).then(
        ({ data }) => {
          if (!data) return;
          const map = new Map<string, string>();
          for (const u of data) {
            const full = `${u.name ?? ""} ${u.surname ?? ""}`.trim();
            if (full) map.set(u.id, full);
          }
          lookup.users = map;
        },
      ),
    );
  }

  if (refs.guestIds.length > 0) {
    tasks.push(
      Promise.resolve(
        mp
          .from("product_guest_members")
          .select("id, full_name")
          .eq("product_id", product_id)
          .in("id", refs.guestIds),
      ).then(({ data }) => {
        if (!data) return;
        const map = new Map<string, string>();
        for (const g of data) {
          if (g.full_name) map.set(g.id, g.full_name);
        }
        lookup.guests = map;
      }),
    );
  }

  if (refs.teamIds.length > 0) {
    tasks.push(
      Promise.resolve(mp.from("teams").select("id, name").in("id", refs.teamIds)).then(
        ({ data }) => {
          if (!data) return;
          lookup.teams = new Map(data.map((t) => [t.id, t.name]));
        },
      ),
    );
  }

  if (refs.periodIds.length > 0) {
    tasks.push(
      Promise.resolve(mp.from("periods").select("id, name").in("id", refs.periodIds)).then(
        ({ data }) => {
          if (!data) return;
          lookup.periods = new Map(data.map((p) => [p.id, p.name]));
        },
      ),
    );
  }

  if (refs.partnerIds.length > 0) {
    tasks.push(
      Promise.resolve(mp.from("partners").select("id, name").in("id", refs.partnerIds)).then(
        ({ data }) => {
          if (!data) return;
          lookup.partners = new Map(data.map((p) => [p.id, p.name]));
        },
      ),
    );
  }

  if (refs.sprintIds.length > 0) {
    tasks.push(
      Promise.resolve(ortak.from("sprints").select("id, name").in("id", refs.sprintIds)).then(
        ({ data }) => {
          if (!data) return;
          lookup.sprints = new Map(data.map((s) => [String(s.id), s.name]));
        },
      ),
    );
  }

  if (refs.needsRoles) {
    tasks.push(
      Promise.resolve(mp.from("project_roles").select("code, label")).then(({ data }) => {
        if (!data) return;
        lookup.project_roles = new Map(data.map((r) => [r.code, r.label]));
      }),
    );
  }

  if (refs.needsCategories) {
    tasks.push(
      Promise.resolve(mp.from("categories").select("code, label")).then(({ data }) => {
        if (!data) return;
        lookup.categories = new Map(data.map((c) => [c.code, c.label]));
      }),
    );
  }

  if (refs.needsPlatforms) {
    tasks.push(
      Promise.resolve(mp.from("platforms").select("code, label")).then(({ data }) => {
        if (!data) return;
        lookup.platforms = new Map(data.map((p) => [p.code, p.label]));
      }),
    );
  }

  if (refs.needsSources) {
    tasks.push(
      Promise.resolve(mp.from("sources").select("code, label")).then(({ data }) => {
        if (!data) return;
        lookup.sources = new Map(data.map((s) => [s.code, s.label]));
      }),
    );
  }

  if (refs.needsTechnologies) {
    tasks.push(
      Promise.resolve(mp.from("technologies").select("code, label")).then(({ data }) => {
        if (!data) return;
        lookup.technologies = new Map(data.map((t) => [t.code, t.label]));
      }),
    );
  }

  if (refs.needsMaturity) {
    tasks.push(
      Promise.resolve(mp.from("maturity_levels").select("code, label")).then(({ data }) => {
        if (!data) return;
        lookup.maturity_levels = new Map(data.map((m) => [m.code, m.label]));
      }),
    );
  }

  await Promise.all(tasks);
  return lookup;
}

/**
 * Ürün işlem geçmişini `marketplace.get_product_activity_log` RPC'sinden sayfalı olarak okur.
 * `limit + 1` kayıt çekerek bir sonraki sayfa olup olmadığını (`has_more`, `next_before_id`) belirler.
 */
export async function loadProductActivityLogPage(
  product_id: string,
  options: { limit?: number; before_id?: number | null } = {},
): Promise<Result<ProductHistoryPage>> {
  const limit = Math.min(
    Math.max(Math.trunc(options.limit ?? DEFAULT_ACTIVITY_LOG_PAGE_SIZE), 1),
    MAX_ACTIVITY_LOG_PAGE_SIZE,
  );
  const supabase = await createClient();
  const { data, error } = await getProductActivityLogRpc(supabase, {
    p_product_id: product_id,
    p_limit: limit + 1,
    ...(options.before_id != null ? { p_before_id: options.before_id } : {}),
  });

  if (error) {
    if (error.code === "42501") {
      return fail(ACTIVITY_LOG_FORBIDDEN_ERROR);
    }
    console.error("[shared/activity-log] get_product_activity_log:", error.code, error.message);
    return fail(ACTIVITY_LOG_LOAD_ERROR);
  }

  const rawRows = data ?? [];
  const has_more = rawRows.length > limit;
  const pageRows = has_more ? rawRows.slice(0, limit) : rawRows;

  if (pageRows.length === 0) {
    return ok({ entries: [], has_more: false, next_before_id: null });
  }

  const lookup = await resolveLookups(supabase, product_id, pageRows);
  const summary = buildProductHistorySummary(pageRows, new Map(), lookup);
  const lastRow = summary.entries[summary.entries.length - 1] ?? null;

  return ok({
    entries: summary.entries,
    has_more,
    next_before_id: has_more && lastRow ? lastRow.id : null,
    created_by: summary.created_by,
    last_edited_by: summary.last_edited_by,
  });
}
