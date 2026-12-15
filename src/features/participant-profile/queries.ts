import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { buildProfilePreview, DEFAULT_PROFILE_SETTINGS } from "./preview";
import { listFeaturedProducts, listHiddenProductIds, readProfileSettings } from "./rpc";
import type { ProfileVisibilityData } from "./types";

export const PROFILE_SETTINGS_ERROR =
  "Profil ayarların şu an okunamadı. Sayfayı yenileyip tekrar dene.";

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
 * Profil görünürlüğü ayarı ve ziyaretçi önizlemesi (T-109 · AC-7.2.1-01/02). Bütün okumalar
 * kullanıcının oturumuyla yapılır; profil tablolarını RLS yalnız sahibine açar.
 * `user_id` çağıranın `requireUser()` ile doğruladığı oturum kullanıcısıdır.
 */
export async function getProfileVisibility(
  user_id: string,
): Promise<Result<ProfileVisibilityData>> {
  const supabase = await createClient();
  const mp = supabase.schema("marketplace");

  const [settings_res, user_res, members_res, hidden_res, featured_res] = await Promise.all([
    readProfileSettings(supabase, user_id),
    supabase
      .schema("ortak")
      .from("users")
      .select("name, surname, avatar_url")
      .eq("id", user_id)
      .maybeSingle(),
    mp.from("product_members").select("product_id, project_role").eq("user_id", user_id),
    listHiddenProductIds(supabase, user_id),
    listFeaturedProducts(supabase, user_id),
  ]);

  if (
    hasError({
      profiles: settings_res.error,
      users: user_res.error,
      product_members: members_res.error,
      profile_hidden_products: hidden_res.error,
      profile_featured_products: featured_res.error,
    }) ||
    !user_res.data
  ) {
    return fail(PROFILE_SETTINGS_ERROR);
  }

  const memberships = members_res.data ?? [];
  const product_ids = memberships.map((m) => m.product_id);
  const role_codes = [
    ...new Set(memberships.map((m) => m.project_role).filter((c): c is string => Boolean(c))),
  ];

  const [products_res, roles_res] = await Promise.all([
    product_ids.length
      ? mp.from("public_products").select("id, name, status").in("id", product_ids)
      : Promise.resolve({ data: [], error: null }),
    role_codes.length
      ? mp.from("project_roles").select("code, label").in("code", role_codes)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (hasError({ public_products: products_res.error, project_roles: roles_res.error })) {
    return fail(PROFILE_SETTINGS_ERROR);
  }

  const public_products = (products_res.data ?? []).flatMap((p) =>
    p.id && p.name && p.status ? [{ id: p.id, name: p.name, status: p.status }] : [],
  );

  const settings = settings_res.data ?? DEFAULT_PROFILE_SETTINGS;
  const preview = buildProfilePreview({
    user_id,
    settings,
    user: user_res.data,
    memberships,
    hidden_product_ids: hidden_res.data,
    featured: featured_res.data,
    public_products,
    role_labels: new Map((roles_res.data ?? []).map((r) => [r.code, r.label])),
  });

  return ok({ is_public: settings.is_public, preview });
}
