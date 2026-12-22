import "server-only";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { signAvatarKeys } from "@/shared/participant-profile/avatar-urls";
import { fail, ok, type Result } from "@/shared/result";
import { listUnitCategories } from "@/shared/units/server";
import { isUnitCode } from "@/shared/units/units";
import { readProfileSettings } from "../rpc";
import {
  buildSelections,
  buildUnitQueues,
  countUpcoming,
  DECISION_ACTIONS,
  type ProgramProfile,
  type TeamMember,
} from "./program-profile";

export const PROGRAM_PROFILE_ERROR = "Profilin şu an yüklenemiyor. Sayfayı yenileyip tekrar dene.";

export const REVIEW_LIMIT = 50;
// shortcut: en son 1000 karar okunur (PostgREST sınırı), aşılırsa sayım veritabanı fonksiyonuna taşınır.
const REVIEW_SCAN_LIMIT = 1000;

/**
 * Diğer Program Ekibi üyeleri. Üyelik (`ortak.user_roles`) yalnız sahibine okunur olduğu için kişiler
 * işlem kaydından bulunur: hiç karar vermemiş üye listede çıkmaz, ekipten ayrılmış ama hesabı etkin
 * kişi çıkabilir. Fotoğraf gösterilmez: `show_photo` başkasına okunmaz.
 * Okunamazsa loglanır ve kart çizilmez.
 */
async function readOtherMembers(
  supabase: Awaited<ReturnType<typeof createClient>>,
  user_id: string,
): Promise<TeamMember[]> {
  // shortcut: son 1000 karar taranır, üye rolü okuma izni gelince ortak.user_roles'a geçilir.
  const logs_res = await supabase
    .schema("marketplace")
    .from("activity_log")
    .select("actor_id")
    .neq("actor_id", user_id)
    .in("action", [...DECISION_ACTIONS])
    .is("details->>past_period", null)
    .order("id", { ascending: false })
    .limit(REVIEW_SCAN_LIMIT);
  if (logs_res.error) {
    console.error("[participant-profile] program members:", logs_res.error.message);
    return [];
  }
  const ids = [...new Set(logs_res.data.map((log) => log.actor_id))];
  if (ids.length === 0) return [];
  const users_res = await supabase
    .schema("ortak")
    .from("users")
    .select("id, name, surname")
    .in("id", ids)
    .eq("is_active", true)
    .order("name");
  if (users_res.error) {
    console.error("[participant-profile] program member users:", users_res.error.message);
    return [];
  }
  return users_res.data.map((u) => ({
    user_id: u.id,
    full_name: `${u.name} ${u.surname}`.trim(),
  }));
}

/**
 * Program Ekibi üyesinin kendi profili: hazırladığı seçkiler, verdiği inceleme kararları ve bütün
 * ekibin kuyruğu (birime göre). Kullanıcının oturumuyla okunur; `user_id` çağıranın `requireUser()`
 * ile doğruladığı oturum kullanıcısıdır. Kişinin sorumlu olduğu birim veritabanında tutulmaz.
 */
export async function getProgramProfile(user_id: string): Promise<Result<ProgramProfile>> {
  await requireProgramTeam();
  const supabase = await createClient();
  const db = supabase.schema("marketplace");

  const [
    user_res,
    settings_res,
    selections_res,
    reviews_res,
    products_res,
    revisions_res,
    units_res,
    other_members,
  ] = await Promise.all([
    supabase
      .schema("ortak")
      .from("users")
      .select("name, surname, avatar_url")
      .eq("id", user_id)
      .maybeSingle(),
    readProfileSettings(supabase, user_id),
    db
      .from("selections")
      .select("id, title, status, event_date, selection_products(product_id)")
      .eq("created_by", user_id)
      .order("event_date", { ascending: false }),
    db
      .from("activity_log")
      .select(
        "id, action, created_at, product_id, product:products!inner(name, category, team:teams(name))",
      )
      .eq("actor_id", user_id)
      .in("action", [...DECISION_ACTIONS])
      // Yalnız yayındaki ürünler (ürün sahibi kararı): geri çevrilip yayımlanmayan ürün görünmez.
      .eq("product.status", "published")
      .eq("product.is_deleted", false)
      // Geçmiş dönem ürününün doğrudan yayımlanması da `published` yazar; inceleme değildir.
      .is("details->>past_period", null)
      .order("id", { ascending: false })
      .limit(REVIEW_SCAN_LIMIT),
    db
      .from("products")
      .select("category, status")
      .in("status", ["published", "pending_review"])
      .eq("is_deleted", false),
    db
      .from("product_revisions")
      .select("product:products!inner(category)")
      .eq("status", "pending")
      .eq("product.is_deleted", false),
    listUnitCategories(),
    readOtherMembers(supabase, user_id),
  ]);

  const errors = Object.entries({
    users: user_res.error,
    profiles: settings_res.error,
    selections: selections_res.error,
    activity_log: reviews_res.error,
    products: products_res.error,
    product_revisions: revisions_res.error,
  }).filter(([, error]) => error);
  for (const [source, error] of errors) {
    console.error(`[participant-profile] program ${source}:`, error?.message);
  }
  if (
    !user_res.data ||
    !selections_res.data ||
    !reviews_res.data ||
    !products_res.data ||
    !revisions_res.data ||
    !units_res.ok ||
    errors.length > 0
  ) {
    return fail(PROGRAM_PROFILE_ERROR);
  }

  const { name, surname, avatar_url } = user_res.data;
  const photos = await signAvatarKeys(supabase, avatar_url ? [avatar_url] : []);
  const category_units = new Map(units_res.data.map((c) => [c.code, c.unit]));
  const selections = buildSelections(selections_res.data);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });

  return ok({
    user_id,
    full_name: `${name ?? ""} ${surname ?? ""}`.trim(),
    headline: settings_res.data?.headline ?? null,
    photo_url: (avatar_url && photos.get(avatar_url)) || null,
    selections,
    upcoming_count: countUpcoming(selections, today),
    reviews: reviews_res.data.slice(0, REVIEW_LIMIT).map(({ product, ...log }) => {
      const unit = category_units.get(product.category ?? "");
      return {
        ...log,
        product_name: product.name ?? "Adsız ürün",
        team_name: product.team?.name ?? null,
        unit: isUnitCode(unit) ? unit : null,
      };
    }),
    other_members,
    has_more_reviews: reviews_res.data.length > REVIEW_LIMIT,
    reviewed_product_count: new Set(reviews_res.data.map((r) => r.product_id)).size,
    units: buildUnitQueues(
      products_res.data,
      revisions_res.data.map((r) => r.product.category),
      category_units,
    ),
  });
}
