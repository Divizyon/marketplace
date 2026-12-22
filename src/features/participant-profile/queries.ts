import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import { cache } from "react";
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

type PublicMemberProduct = { id: string; name: string; status: string };

/**
 * Kişinin ekibinde olduğu, vitrine açık (Yayında ya da Arşivlendi) ürünler. Biri bile varsa
 * profil sayfası açıktır (T-150); ayarlar ekranı ve hesap menüsü bu tek koşulu kullanır.
 * Okunamazsa `null`.
 */
async function readPublicMemberProducts(user_id: string): Promise<PublicMemberProduct[] | null> {
  const mp = (await createClient()).schema("marketplace");
  const members_res = await mp.from("product_members").select("product_id").eq("user_id", user_id);
  if (hasError({ product_members: members_res.error })) return null;

  const product_ids = (members_res.data ?? []).map((m) => m.product_id);
  const products_res = product_ids.length
    ? await mp.from("public_products").select("id, name, status").in("id", product_ids)
    : { data: [], error: null };
  if (hasError({ public_products: products_res.error })) return null;

  return (products_res.data ?? []).flatMap((p) =>
    p.id && p.name && p.status ? [{ id: p.id, name: p.name, status: p.status }] : [],
  );
}

/**
 * Oturum kullanıcısının profil sayfası açık mı (T-150). Hesap menüsü her sayfada çizildiği için
 * istek başına bir kez okunur (`cache`). Okunamazsa `false`: menüde bağlantı pasif görünür,
 * profil sayfası zaten kendi kontrolünü yapar.
 */
export const hasPublicProfile = cache(
  async (user_id: string): Promise<boolean> =>
    ((await readPublicMemberProducts(user_id))?.length ?? 0) > 0,
);

/**
 * Profil ayarları ekranının verisi: bölüm bazında gizlilik (T-110 · AC-7.2.2-01), öne çıkanlar
 * (T-111) ve profil sayfasının açık olup olmadığı (T-150: vitrine açık bir ürünün ekibinde olmak).
 * Bütün okumalar kullanıcının oturumuyla yapılır; profil tablolarını RLS yalnız sahibine açar.
 * `user_id` çağıranın `requireUser()` ile doğruladığı oturum kullanıcısıdır.
 */
export async function getProfileSettings(user_id: string): Promise<Result<ProfileSettingsData>> {
  const supabase = await createClient();

  const [settings_res, public_products, featured_res] = await Promise.all([
    readProfileSettings(supabase, user_id),
    readPublicMemberProducts(user_id),
    listFeaturedProducts(supabase, user_id),
  ]);

  if (
    hasError({
      profiles: settings_res.error,
      profile_featured_products: featured_res.error,
    }) ||
    !public_products
  ) {
    return fail(PROFILE_SETTINGS_ERROR);
  }

  const settings = settings_res.data ?? DEFAULT_PROFILE_SETTINGS;
  const sections = Object.fromEntries(
    PROFILE_SECTIONS.map((section) => [section, settings[section]]),
  ) as Record<ProfileSection, boolean>;

  return ok({
    user_id,
    has_public_profile: public_products.length > 0,
    accepts_contact_requests: settings.accepts_contact_requests,
    about: { headline: settings.headline, bio: settings.bio },
    privacy: { sections },
    featured: buildFeaturedProducts(public_products, featured_res.data),
  });
}
