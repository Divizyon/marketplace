import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { signStorageKeys } from "@/shared/product-images/signed-urls";
import { fail, ok, type Result } from "@/shared/result";
import { TEAM_IMAGE_BUCKET } from "@/shared/team/bucket";
import { team_schema } from "@/shared/team/database";
import { is_team_id } from "./schemas";
import type { MyTeam, TeamActivity, TeamIdentity } from "./types";

const LOAD_FAILED = "Ekip bilgileri şu an yüklenemiyor. Birazdan tekrar deneyin.";
const ACTIVITY_LIMIT = 50;

const ACTIVITY_LABELS: Record<string, string> = {
  logo_changed: "Logo değiştirildi",
  logo_removed: "Logo kaldırıldı",
  cover_changed: "Kapak değiştirildi",
  cover_removed: "Kapak kaldırıldı",
  story_changed: "Hikâye değiştirildi",
  story_removed: "Hikâye kaldırıldı",
};

function read_failure(scope: string, error: { code?: string; message: string }): Result<never> {
  console.error(`[team-identity] ${scope}:`, error.code, error.message);
  return fail(LOAD_FAILED);
}

/**
 * Düzenleme ekranının verisi; ekip yoksa `null`. Yetkiyi çağıran sayfa denetler. Görseller
 * kullanıcının oturumuyla imzalanır; imzalanamayan görselin `url`'i `null`'dır, kaydı kaybolmaz.
 */
export const get_team_identity = cache(
  async (team_id: string): Promise<Result<TeamIdentity | null>> => {
    if (!is_team_id(team_id)) return ok(null);
    const supabase = await createClient();
    const db = team_schema(supabase);
    const [{ data, error }, public_page] = await Promise.all([
      db
        .from("teams")
        .select("id, name, is_active, logo_path, cover_path, story, updated_at")
        .eq("id", team_id)
        .maybeSingle(),
      db.from("public_teams").select("slug").eq("id", team_id).maybeSingle(),
    ]);
    if (error) return read_failure("teams", error);
    // Yalnız "Ekip sayfasını gör" bağlantısını etkiler; okunamazsa bağlantı çizilmez.
    if (public_page.error) read_failure("public_teams", public_page.error);
    if (!data) return ok(null);

    const { logo_path, cover_path, story, ...team } = data;
    const keys = [logo_path, cover_path].filter((path) => path !== null);
    const urls = await signStorageKeys(supabase, keys, TEAM_IMAGE_BUCKET);
    const image = (path: string | null) => (path ? { path, url: urls.get(path) ?? null } : null);
    return ok({
      ...team,
      public_slug: public_page.data?.slug ?? null,
      logo: image(logo_path),
      cover: image(cover_path),
      story: story ?? "",
    });
  },
);

/** Kimlik değişikliklerinin geçmişi, en yeni önce (AC-7.3.2-04). Ad okunamazsa satır yine görünür. */
export async function list_team_activity(team_id: string): Promise<Result<TeamActivity[]>> {
  const supabase = await createClient();
  const { data, error } = await team_schema(supabase)
    .from("team_activity_log")
    .select("id, actor_id, action, details, created_at")
    .eq("team_id", team_id)
    .order("id", { ascending: false })
    .limit(ACTIVITY_LIMIT);
  if (error) return read_failure("team_activity_log", error);

  const names = new Map<string, string>();
  const actor_ids = [...new Set(data.map(({ actor_id }) => actor_id))];
  if (actor_ids.length > 0) {
    const users = await supabase
      .schema("ortak")
      .from("users")
      .select("id, name, surname")
      .in("id", actor_ids);
    if (users.error) console.error("[team-identity] ortak.users:", users.error.message);
    for (const { id, name, surname } of users.data ?? []) {
      const full_name = [name, surname].filter(Boolean).join(" ").trim();
      if (full_name) names.set(id, full_name);
    }
  }

  return ok(
    data.map(({ id, actor_id, action, details, created_at }) => {
      const { by, reason } = (details ?? {}) as { by?: unknown; reason?: unknown };
      return {
        id,
        label: ACTIVITY_LABELS[action] ?? "Ekip sayfası güncellendi",
        actor_name: names.get(actor_id) ?? "Bilinmeyen kullanıcı",
        created_at,
        by_program_team: by === "program_team",
        reason: typeof reason === "string" ? reason : null,
      };
    }),
  );
}

/**
 * Kişinin üyesi olduğu aktif ekipler; Ürünlerim'deki bağlantılar için. Yalnız gösterim içindir:
 * düzenleme yetkisine sayfada ve kayıtta `lib/auth` karar verir.
 */
export async function list_my_teams(user_id: string): Promise<Result<MyTeam[]>> {
  const supabase = await createClient();
  const squads = await supabase
    .schema("ortak")
    .from("squad_members")
    .select("squad_id")
    .eq("user_id", user_id)
    .eq("member_role", "uye")
    .is("left_on", null);
  if (squads.error) return read_failure("squad_members", squads.error);
  if (squads.data.length === 0) return ok([]);

  const teams = await supabase
    .schema("marketplace")
    .from("teams")
    .select("id, name")
    .eq("is_active", true)
    .in(
      "squad_id",
      squads.data.map(({ squad_id }) => squad_id),
    )
    .order("name");
  if (teams.error) return read_failure("teams.mine", teams.error);
  return ok(teams.data);
}
