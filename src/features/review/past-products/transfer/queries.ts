import "server-only";
import { createClient } from "@/lib/supabase/server";
import { listGuestMembersDb } from "../guest-members/rpc";
import { listTransferCandidatesRpc } from "./rpc";
import type { CurrentProductOwner, TransferPanelData, UnmatchedGuestOption } from "./types";

/**
 * Yönetim devri paneli verisi (T-091 · US-6.2.4):
 * mevcut Ürün Sahibi, aktif çekirdek katılımcı adayları (`is_active = true`) ve
 * eşleştirilmemiş hesapsız üyeler.
 */
export async function loadTransferPanelData(product_id: string): Promise<TransferPanelData> {
  const supabase = await createClient();
  const mp = supabase.schema("marketplace");

  const [owner_res, candidates_res, guests_res, roles_res] = await Promise.all([
    mp
      .from("product_members")
      .select("user_id")
      .eq("product_id", product_id)
      .eq("is_owner", true)
      .maybeSingle(),
    listTransferCandidatesRpc(supabase),
    listGuestMembersDb(supabase, product_id),
    mp.from("project_roles").select("code, label"),
  ]);

  let current_owner: CurrentProductOwner | null = null;
  if (!owner_res.error && owner_res.data?.user_id) {
    const owner_id = owner_res.data.user_id;
    const { data: user_row } = await supabase
      .schema("ortak")
      .from("users")
      .select("name, surname")
      .eq("id", owner_id)
      .maybeSingle();
    const full_name = user_row ? `${user_row.name ?? ""} ${user_row.surname ?? ""}`.trim() : "";
    current_owner = { user_id: owner_id, name: full_name || null };
  }

  const role_label_by_code = new Map((roles_res.data ?? []).map((r) => [r.code, r.label]));
  const unmatched_guests: UnmatchedGuestOption[] = (guests_res.data ?? [])
    .filter((g) => g.matched_user_id === null)
    .map((g) => ({
      id: g.id,
      full_name: g.full_name,
      project_role_label: g.project_role ? (role_label_by_code.get(g.project_role) ?? null) : null,
    }));

  return {
    current_owner,
    candidates: candidates_res.error ? [] : (candidates_res.data ?? []),
    unmatched_guests,
  };
}
