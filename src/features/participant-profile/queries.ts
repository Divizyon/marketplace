import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { listFeaturedProducts, readProfileSettings } from "./rpc";
import { PROFILE_SECTIONS, type ProfileSection } from "./schemas";
import { buildFeaturedProducts } from "./featured";
import type { ProfileSettings, ProfileSettingsData } from "./types";

export const PROFILE_SETTINGS_ERROR =
  "Profil ayarların şu an okunamadı. Sayfayı yenileyip tekrar dene.";

/** `marketplace.profiles` kolon varsayılanları (divizyon-veri #255). Satır yoksa bunlar geçerlidir. */
export const DEFAULT_PROFILE_SETTINGS: ProfileSettings = {
  headline: null,
  bio: null,
  show_photo: true,
  show_periods: true,
  show_badges: true,
  show_collaborators: true,
  show_timeline: true,
  accepts_contact_requests: false,
};

/** Hatalı kaynakları loglar; en az biri hatalıysa `true`. */
function hasError(errors: Record<string, PostgrestError | null>): boolean {
  let failed = false;
  for (const [source, error] of Object.entries(errors)) {
    if (!error) continue;
    console.error(`[participant-profile] ${source}:`, error.code, error.message);
    failed = true;
  }
  return failed;
}

/**
 * Profil ayarları ekranının verisi: bölüm bazında gizlilik (T-110 · AC-7.2.2-01), öne çıkanlar
 * (T-111) ve profil sayfasının açık olup olmadığı (T-150: vitrine açık bir ürünün ekibinde olmak).
 * Bütün okumalar kullanıcının oturumuyla yapılır; profil tablolarını RLS yalnız sahibine açar.
 * `user_id` çağıranın `requireUser()` ile doğruladığı oturum kullanıcısıdır.
 */
export async function getProfileSettings(user_id: string): Promise<Result<ProfileSettingsData>> {
  const supabase = await createClient();
  const mp = supabase.schema("marketplace");

  const [settings_res, members_res, featured_res] = await Promise.all([
    readProfileSettings(supabase, user_id),
    mp.from("product_members").select("product_id").eq("user_id", user_id),
    listFeaturedProducts(supabase, user_id),
  ]);

  if (
    hasError({
      profiles: settings_res.error,
      product_members: members_res.error,
      profile_featured_products: featured_res.error,
    })
  ) {
    return fail(PROFILE_SETTINGS_ERROR);
  }

  const product_ids = (members_res.data ?? []).map((m) => m.product_id);
  const products_res = product_ids.length
    ? await mp.from("public_products").select("id, name, status").in("id", product_ids)
    : { data: [], error: null };

  if (hasError({ public_products: products_res.error })) return fail(PROFILE_SETTINGS_ERROR);

  const public_products = (products_res.data ?? []).flatMap((p) =>
    p.id && p.name && p.status ? [{ id: p.id, name: p.name, status: p.status }] : [],
  );

  const settings = settings_res.data ?? DEFAULT_PROFILE_SETTINGS;
  const sections = Object.fromEntries(
    PROFILE_SECTIONS.map((section) => [section, settings[section]]),
  ) as Record<ProfileSection, boolean>;

  return ok({
    user_id,
    has_public_profile: public_products.length > 0,
    accepts_contact_requests: settings.accepts_contact_requests,
    privacy: { sections },
    featured: buildFeaturedProducts(public_products, featured_res.data),
  });
}
