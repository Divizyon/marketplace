"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PROFILE_SETTINGS_PATH } from "./paths";
import { insertProfileVisibility, updateProfileVisibility } from "./rpc";
import { parseProfileVisibility } from "./schemas";
import type { ProfileVisibilityState } from "./types";

const SAVE_ERROR = "Profil görünürlüğü kaydedilemedi. Birazdan tekrar dene.";
const INVALID_INPUT_ERROR = "Geçersiz seçim. Sayfayı yenileyip tekrar dene.";
const NO_PERMISSION_ERROR = "Bu ayarı yalnızca profil sahibi değiştirebilir.";

/**
 * "Profilim herkese açık olsun" seçeneğini kaydeder (T-109 · AC-7.2.1-01/04).
 *
 * - Oturum `requireUser` ile doğrulanır; satır her zaman oturum kullanıcısınınkidir (istemciden
 *   `user_id` alınmaz). RLS de yalnız sahibine yazma izni verir.
 * - Satır yoksa varsayılanlarla oluşturulur. `upsert` kullanılmaz (bkz. rpc.ts): önce güncellenir,
 *   satır yoksa eklenir; eşzamanlı ilk ekleme `23505` verirse güncelleme bir kez daha denenir.
 * - İzin kaydı (`profile_consent_log`) veritabanı tetikleyicisiyle yazılır; değer değişmediyse kayıt
 *   düşmez, bu yüzden mükerrer tıklama mükerrer kayıt oluşturmaz.
 */
export async function setProfileVisibilityAction(
  _state: ProfileVisibilityState,
  form_data: FormData,
): Promise<ProfileVisibilityState> {
  const user = await requireUser(PROFILE_SETTINGS_PATH);
  const parsed = parseProfileVisibility(form_data);
  if (!parsed.ok) return { error: INVALID_INPUT_ERROR };
  const { is_public } = parsed;

  const supabase = await createClient();
  const saved = await save(supabase, user.id, is_public);
  if (saved !== "ok") {
    return { error: saved === "forbidden" ? NO_PERMISSION_ERROR : SAVE_ERROR, is_public };
  }

  revalidatePath(PROFILE_SETTINGS_PATH);
  return { success: true, is_public };
}

type ServerClient = Awaited<ReturnType<typeof createClient>>;

async function save(
  supabase: ServerClient,
  user_id: string,
  is_public: boolean,
): Promise<"ok" | "forbidden" | "error"> {
  const updated = await updateProfileVisibility(supabase, user_id, is_public);
  if (updated.error) return report("update", updated.error.code);
  if (updated.data.length > 0) return "ok";

  const inserted = await insertProfileVisibility(supabase, user_id, is_public);
  if (!inserted.error) return "ok";
  if (inserted.error.code !== "23505") return report("insert", inserted.error.code);

  // Satırı aynı anda başka bir istek oluşturdu: güncellemeyi bir kez daha dene.
  const retried = await updateProfileVisibility(supabase, user_id, is_public);
  if (retried.error) return report("update (retry)", retried.error.code);
  return retried.data.length > 0 ? "ok" : report("update (retry)", "no_row");
}

function report(step: string, code: string): "forbidden" | "error" {
  console.error("[participant-profile] profiles", step, code);
  return code === "42501" ? "forbidden" : "error";
}
