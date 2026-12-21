"use server";

import { revalidatePath } from "next/cache";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { expireShowcaseProducts } from "@/shared/cache/tags";
import type { FormState } from "@/shared/result";
import { createTeamRpc, deleteTeamRpc, updateTeamRpc } from "./rpc";
import { parseTeamForm } from "./schemas";
import type { TeamFormState } from "./types";

const NO_PERMISSION_ERROR = "Bu işlem için Program Ekibi yazma yetkisi gerekli.";
const SAVE_ERROR = "Ekip kaydedilemedi. Birazdan tekrar dene.";
const DELETE_ERROR = "Ekip silinemedi. Birazdan tekrar dene.";
const HAS_PRODUCTS_ERROR = "Bu ekibe bağlı ürün bulunduğu için ekip silinemez.";
const NOT_FOUND_ERROR = "Ekip bulunamadı. Sayfayı yenileyip tekrar dene.";
const INVALID_INPUT_ERROR = "Ekip bilgileri geçersiz. Alanları kontrol edip tekrar dene.";

function revalidateTeams() {
  revalidatePath("/review/teams");
  revalidatePath("/review/missing-info");
}

/**
 * Yeni ekip oluşturur (`create_team`, T-089 · AC-6.2.2-01).
 * Türkçe karakter farkı gözetmeden aynı ad varsa mevcut ekibi `existing_team` ile döndürür.
 */
export async function createTeamAction(
  _state: TeamFormState,
  form_data: FormData,
): Promise<TeamFormState> {
  await requireProgramTeam();
  const parsed = parseTeamForm(form_data);
  if (!parsed.ok) return { values: parsed.values, fieldErrors: parsed.fieldErrors };

  const supabase = await createClient();
  const { data, error } = await createTeamRpc(supabase, {
    p_name: parsed.data.name,
    p_is_active: parsed.data.is_active,
    p_period_ids: parsed.data.period_ids,
  });

  if (error?.code === "42501") return { values: parsed.data, error: NO_PERMISSION_ERROR };
  if (error?.code === "22023") return { values: parsed.data, error: INVALID_INPUT_ERROR };
  if (error) {
    console.error("[review/teams] create_team:", error.code, error.hint);
    return { values: parsed.data, error: SAVE_ERROR };
  }

  const row = data?.[0];
  if (!row) return { values: parsed.data, error: SAVE_ERROR };

  if (row.already_exists) {
    return {
      values: parsed.data,
      existing_team: { id: row.id, name: row.name, is_active: row.is_active },
    };
  }

  revalidateTeams();
  return { success: true };
}

/**
 * Ekibin adını, Aktif/Pasif durumunu ve dönemlerini (`marketplace.team_periods`) günceller
 * (`update_team`, T-089 · AC-6.2.2-01/02/03). Ad değişince bağlı ürünlerde otomatik yansır.
 */
export async function updateTeamAction(
  team_id: string,
  _state: TeamFormState,
  form_data: FormData,
): Promise<TeamFormState> {
  await requireProgramTeam();
  const parsed = parseTeamForm(form_data);
  if (!parsed.ok) return { values: parsed.values, fieldErrors: parsed.fieldErrors };

  const supabase = await createClient();
  const { data, error } = await updateTeamRpc(supabase, {
    p_team_id: team_id,
    p_name: parsed.data.name,
    p_is_active: parsed.data.is_active,
    p_period_ids: parsed.data.period_ids,
  });

  if (error?.code === "42501") return { values: parsed.data, error: NO_PERMISSION_ERROR };
  if (error?.code === "22023") return { values: parsed.data, error: INVALID_INPUT_ERROR };
  if (error) {
    console.error("[review/teams] update_team:", error.code, error.hint);
    return { values: parsed.data, error: SAVE_ERROR };
  }

  const row = data?.[0];
  if (!row) return { values: parsed.data, error: NOT_FOUND_ERROR };

  if (row.conflict_team_id && row.conflict_team_name) {
    return {
      values: parsed.data,
      existing_team: { id: row.conflict_team_id, name: row.conflict_team_name },
    };
  }

  revalidateTeams();
  expireShowcaseProducts();
  return { success: true };
}

/**
 * Ürünü olmayan ekibi siler (`delete_team`, T-089 · AC-6.2.2-03).
 * Ürüne bağlı ekipte veritabanı `23503` (`team_has_products`) döner.
 */
export async function deleteTeamAction(team_id: string): Promise<FormState> {
  await requireProgramTeam();

  const supabase = await createClient();
  const { data, error } = await deleteTeamRpc(supabase, team_id);

  if (error?.code === "42501") return { error: NO_PERMISSION_ERROR };
  if (error?.code === "23503") return { error: HAS_PRODUCTS_ERROR };
  if (error) {
    console.error("[review/teams] delete_team:", error.code, error.hint);
    return { error: DELETE_ERROR };
  }
  if (data !== true) return { error: NOT_FOUND_ERROR };

  revalidateTeams();
  return { success: true };
}
