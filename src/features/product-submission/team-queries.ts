import "server-only";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { isUuid, toFullName } from "./team-schemas";
import { listActiveParticipants } from "./team-rpc";
import type { ProductTeamLookup, ProductTeamMember } from "./team-types";
import type { SelectOption } from "./types";

const LOAD_ERROR = "Ürün ekibi şu an yüklenemiyor.";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Aktif katılımcılar (Çekirdek katılımcı listesi): 'program' uygulamasının 'katilimci' rolü olan ve
 * is_active = true olan kişiler; Mentor ve Program Ekibi girmez (5 Ara karar, team-rpc.ts başındaki not).
 * Ekran tarafındaki TEK çağrı yeridir (Tech Lead); sayfa da action'lar da bunu kullanır.
 */
export async function getActiveParticipants(
  supabase?: ServerClient,
): Promise<Result<{ id: string; fullName: string }[]>> {
  const client = supabase ?? (await createClient());
  const result = await listActiveParticipants(client);
  if (!result.ok) {
    console.error("[product-submission] getActiveParticipants:", result.error.message);
    return fail("Katılımcı listesi şu an yüklenemiyor.");
  }
  return ok(
    result.data
      .map((row) => ({ id: row.id, fullName: toFullName(row.name, row.surname) ?? "" }))
      .filter((row) => row.fullName)
      .sort((a, b) => a.fullName.localeCompare(b.fullName, "tr-TR")),
  );
}

/** Proje rolleri (AC-1.3.1-02). Değerler koda yazılmaz; project_roles sözlüğünden okunur. */
export async function getProjectRoles(supabase?: ServerClient): Promise<Result<SelectOption[]>> {
  const client = supabase ?? (await createClient());
  const { data, error } = await client
    .schema("marketplace")
    .from("project_roles")
    .select("code, label")
    .order("position");
  if (error) {
    console.error("[product-submission] getProjectRoles:", error.message);
    return fail("Proje rolleri şu an yüklenemiyor.");
  }
  return ok(data.map((r) => ({ value: r.code, label: r.label })));
}

/**
 * Üyelerin "Ad Soyad"ı, `ortak.users`'tan. Ad yoksa veya okunamazsa aktif katılımcı listesindeki
 * ad korunur. İki kaynakta da ad yoksa "Ekip üyesi" gösterilir.
 */
async function get_member_names(
  supabase: ServerClient,
  user_ids: string[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  if (user_ids.length === 0) return names;
  const { data, error } = await supabase
    .schema("ortak")
    .from("users")
    .select("id, name, surname")
    .in("id", user_ids);
  if (error) {
    console.error("[product-submission] get_member_names:", error.message);
    return names;
  }
  for (const user of data ?? []) {
    if (!user.name?.trim() || !user.surname?.trim()) continue;
    const full_name = toFullName(user.name, user.surname);
    if (full_name) names.set(user.id, full_name);
  }
  return names;
}

/**
 * Ürün ekibi sayfasının verisi (US-1.3.1). Silinmiş ya da bulunamayan ürün `not_found`.
 * Yetki kontrolü çağıran sayfada `requireProductMember` ile yapılır; sorgular oturumla çalışır (RLS).
 *
 * Üye adları `ortak.users`'tan üyelerin kimlikleriyle okunur (salt okuma; oturum açan herkes okur,
 * divizyon-veri · ortak/policies/10_users.sql). Böylece aktif katılımcı listesinde olmayan üye de
 * (Ürün Sahibi dahil) adıyla görünür (QA TS-F1.3-001, PO kararı). Vitrindeki "Ekip üyesi" gösterimi
 * bundan etkilenmez.
 *
 * `viewerId` yalnızca düğme görünürlüğü (Ürün Sahibi mi) için kullanılır; yetki değildir.
 */
export async function getProductTeam(
  productId: string,
  viewerId: string,
): Promise<Result<ProductTeamLookup>> {
  if (!isUuid(productId)) return ok({ kind: "not_found" });
  const supabase = await createClient();
  const db = supabase.schema("marketplace");

  const [product, members, roles, participants] = await Promise.all([
    db
      .from("products")
      .select("id, name")
      .eq("id", productId)
      .eq("is_deleted", false)
      .maybeSingle(),
    db
      .from("product_members")
      .select("user_id, project_role, is_owner, created_at")
      .eq("product_id", productId)
      .order("created_at"),
    getProjectRoles(supabase),
    getActiveParticipants(supabase),
  ]);

  if (product.error || members.error) {
    console.error(
      "[product-submission] getProductTeam:",
      (product.error ?? members.error)?.message,
    );
    return fail(LOAD_ERROR);
  }
  if (!roles.ok) return fail(roles.error);
  if (!participants.ok) return fail(participants.error);
  if (!product.data) return ok({ kind: "not_found" });

  const names = await get_member_names(
    supabase,
    members.data.map((m) => m.user_id),
  );
  const participant_names = new Map(participants.data.map((p) => [p.id, p.fullName]));
  const roleLabels = new Map(roles.data.map((r) => [r.value, r.label]));

  const teamMembers: ProductTeamMember[] = members.data
    .map((m) => ({
      user_id: m.user_id,
      name: names.get(m.user_id) ?? participant_names.get(m.user_id) ?? null,
      project_role: m.project_role,
      project_role_label: m.project_role ? (roleLabels.get(m.project_role) ?? null) : null,
      is_owner: m.is_owner,
    }))
    // Ürün Sahibi üstte, diğerleri eklenme sırasıyla.
    .sort((a, b) => Number(b.is_owner) - Number(a.is_owner));

  const memberIds = new Set(teamMembers.map((m) => m.user_id));

  return ok({
    kind: "found",
    team: {
      // Taslakta ad henüz boş olabilir (şema: nullable).
      product: { id: product.data.id, name: product.data.name ?? "" },
      members: teamMembers,
      roles: roles.data,
      candidates: participants.data
        .filter((p) => !memberIds.has(p.id))
        .map((p) => ({ value: p.id, label: p.fullName })),
      viewer: { isOwner: teamMembers.some((m) => m.user_id === viewerId && m.is_owner) },
    },
  });
}
