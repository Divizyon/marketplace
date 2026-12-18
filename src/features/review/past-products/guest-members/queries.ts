import "server-only";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { E6_SCOPE_REQUIRED_ERROR, checkProductE6Scope } from "../scope";
import { listGuestMembersDb } from "./rpc";
import type { GuestMemberRow, GuestMembersPageData, ProjectRoleOption } from "./types";

export const GUEST_MEMBERS_LOAD_ERROR =
  "Hesapsız ekip üyeleri şu an okunamadı. Sayfayı yenileyip tekrar dene.";
export const GUEST_PRODUCT_NOT_FOUND = "Ürün bulunamadı.";

/** Program Ekibi hesapsız ekip üyeleri sayfası verisi (T-090 · US-6.2.3). */
export async function loadGuestMembersPageData(
  product_id: string,
): Promise<Result<GuestMembersPageData>> {
  const supabase = await createClient();
  const mp = supabase.schema("marketplace");

  const [scope, product_res, guests_res, roles_res] = await Promise.all([
    checkProductE6Scope(supabase, product_id),
    mp.from("products").select("id, name, is_deleted").eq("id", product_id).maybeSingle(),
    listGuestMembersDb(supabase, product_id),
    mp.from("project_roles").select("code, label").order("position", { ascending: true }),
  ]);

  if (!scope.ok) {
    return fail(scope.reason === "not_found" ? GUEST_PRODUCT_NOT_FOUND : GUEST_MEMBERS_LOAD_ERROR);
  }
  if (!scope.is_program_managed) {
    return fail(E6_SCOPE_REQUIRED_ERROR);
  }

  if (product_res.error || guests_res.error || roles_res.error) {
    console.error("[review/past-products/guest-members] load error");
    return fail(GUEST_MEMBERS_LOAD_ERROR);
  }

  if (!product_res.data || product_res.data.is_deleted) {
    return fail(GUEST_PRODUCT_NOT_FOUND);
  }

  const roles: ProjectRoleOption[] = roles_res.data ?? [];
  const role_label_by_code = new Map(roles.map((r) => [r.code, r.label]));

  const members: GuestMemberRow[] = (guests_res.data ?? []).map((row) => ({
    ...row,
    project_role_label: row.project_role
      ? (role_label_by_code.get(row.project_role) ?? null)
      : null,
  }));

  return ok({
    product_id: product_res.data.id,
    product_name: product_res.data.name ?? "(Adsız ürün)",
    members,
    roles,
  });
}
