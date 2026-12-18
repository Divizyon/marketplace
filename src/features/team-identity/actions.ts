"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import {
  canDecideMarketplaceProducts,
  require_team_identity_editor,
  TEAM_IDENTITY_EDITOR_REQUIRED,
} from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/shared/result";
import { team_schema } from "@/shared/team/database";
import { INVALID_FORM, is_team_id, parse_identity_form, parse_removal_form } from "./schemas";
import type { IdentityFormState } from "./types";

const SAVE_FAILED = "Ekip sayfası kaydedilemedi. Birazdan tekrar deneyin.";
const REMOVE_FAILED = "İçerik kaldırılamadı. Birazdan tekrar deneyin.";
const CONFLICT =
  "Siz düzenlerken ekip bilgileri değişti, kaydınız yazılmadı. Metninizi kopyalayıp sayfayı yenileyin ve tekrar deneyin.";
const REJECTED = "Görsel ya da metin kabul edilmedi. Görseli yeniden yükleyip tekrar deneyin.";
const PROGRAM_TEAM_WRITE_REQUIRED = "Bu işlem için Program Ekibi yazma yetkisi gerekli.";

function revalidate_team(team_id: string) {
  revalidatePath(`/products/teams/${team_id}`);
  revalidatePath("/teams/[slug]", "page");
}

/**
 * Logo, kapak ve hikâyeyi birlikte kaydeder (AC-7.3.2-01, 04). Değişiklik incelemesiz yansır ve
 * veritabanı fonksiyonunda işlem geçmişine yazılır. Kayıt, formun açıldığı sürüme koşulludur.
 */
export async function save_team_identity(
  team_id: string,
  previous: IdentityFormState,
  form_data: FormData,
): Promise<IdentityFormState> {
  // Hatalı denemeden sonra da son başarılı kaydın sürümü korunur.
  const { updated_at } = previous;
  if (!is_team_id(team_id)) return { updated_at, error: INVALID_FORM };
  try {
    await require_team_identity_editor(team_id);
  } catch (error) {
    unstable_rethrow(error);
    const denied = error instanceof Error && error.message === TEAM_IDENTITY_EDITOR_REQUIRED;
    if (!denied) console.error("[team-identity] yetki:", error);
    return { updated_at, error: denied ? TEAM_IDENTITY_EDITOR_REQUIRED : SAVE_FAILED };
  }

  const parsed = parse_identity_form(team_id, form_data);
  if (!parsed.ok) {
    return parsed.story_error
      ? { updated_at, fieldErrors: { story: parsed.story_error } }
      : { updated_at, error: parsed.error };
  }

  const { data, error } = await team_schema(await createClient()).rpc("update_team_identity", {
    p_team_id: team_id,
    p_expected_updated_at: parsed.data.expected_updated_at,
    p_logo_path: parsed.data.logo_path,
    p_cover_path: parsed.data.cover_path,
    p_story: parsed.data.story,
  });
  if (error?.code === "42501") return { updated_at, error: TEAM_IDENTITY_EDITOR_REQUIRED };
  if (error?.code === "22023") return { updated_at, error: REJECTED };
  if (error) {
    console.error("[team-identity] update_team_identity:", error.code, error.message);
    return { updated_at, error: SAVE_FAILED };
  }
  if (!data) return { updated_at, error: CONFLICT };

  revalidate_team(team_id);
  return { success: true, updated_at: data };
}

/**
 * Program Ekibi uygunsuz içeriği kaldırır (AC-7.3.2-04). Aktif ekipte Program Ekibi düzenlemez,
 * yalnız kaldırır. Zaten boş olan alan için tekrar çağrı hata değildir.
 */
export async function remove_team_content(
  team_id: string,
  _state: FormState,
  form_data: FormData,
): Promise<FormState> {
  await requireUser();
  if (!is_team_id(team_id)) return { error: INVALID_FORM };
  if (!(await canDecideMarketplaceProducts())) return { error: PROGRAM_TEAM_WRITE_REQUIRED };
  const parsed = parse_removal_form(form_data);
  if (!parsed.ok) return { error: parsed.error };

  const { error } = await team_schema(await createClient()).rpc("remove_team_identity_content", {
    p_team_id: team_id,
    p_fields: parsed.data.fields,
    p_reason: parsed.data.reason,
  });
  if (error?.code === "42501") return { error: PROGRAM_TEAM_WRITE_REQUIRED };
  if (error) {
    console.error("[team-identity] remove_team_identity_content:", error.code, error.message);
    return { error: REMOVE_FAILED };
  }
  revalidate_team(team_id);
  return { success: true };
}
