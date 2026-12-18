import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { buildProfilePreview, DEFAULT_PROFILE_SETTINGS } from "./preview";
import { listFeaturedProducts, listHiddenProductIds, readProfileSettings } from "./rpc";
import { PRODUCT_STATUS_LABELS, type ProductStatus } from "@/shared/product-status";
import { PROFILE_SECTIONS, type ProfileSection } from "./schemas";
import { buildFeaturedProducts } from "./featured";
import type { MemberProduct, ProfileSettingsData } from "./types";

export const PROFILE_SETTINGS_ERROR =
  "Profil ayarların şu an okunamadı. Sayfayı yenileyip tekrar dene.";

function isProductStatus(value: string): value is ProductStatus {
  return Object.hasOwn(PRODUCT_STATUS_LABELS, value);
}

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
 * Profil ayarları ekranının verisi: görünürlük ve ziyaretçi önizlemesi (T-109 · AC-7.2.1-01/02),
 * bölüm ve ürün bazında gizlilik (T-110 · AC-7.2.2-01/02). Bütün okumalar kullanıcının oturumuyla
 * yapılır; profil tablolarını RLS yalnız sahibine açar.
 * `user_id` çağıranın `requireUser()` ile doğruladığı oturum kullanıcısıdır.
 */
export async function getProfileSettings(user_id: string): Promise<Result<ProfileSettingsData>> {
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

  const [products_res, roles_res, member_products_res] = await Promise.all([
    product_ids.length
      ? mp.from("public_products").select("id, name, status").in("id", product_ids)
      : Promise.resolve({ data: [], error: null }),
    role_codes.length
      ? mp.from("project_roles").select("code, label").in("code", role_codes)
      : Promise.resolve({ data: [], error: null }),
    // "Bu üründe adım görünmesin" listesi: silinmemiş bütün üyelikler, taslaklar dahil (AC-7.2.2-02).
    product_ids.length
      ? mp.from("products").select("id, name, status").in("id", product_ids).eq("is_deleted", false)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (
    hasError({
      public_products: products_res.error,
      project_roles: roles_res.error,
      products: member_products_res.error,
    })
  ) {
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

  const hidden = new Set(hidden_res.data);
  const products: MemberProduct[] = (member_products_res.data ?? [])
    .flatMap((p) =>
      isProductStatus(p.status)
        ? [{ product_id: p.id, name: p.name, status: p.status, hidden: hidden.has(p.id) }]
        : [],
    )
    .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", "tr-TR"));

  const sections = Object.fromEntries(
    PROFILE_SECTIONS.map((section) => [section, settings[section]]),
  ) as Record<ProfileSection, boolean>;

  return ok({
    user_id,
    visibility: { is_public: settings.is_public, preview },
    privacy: { sections, products },
    featured: buildFeaturedProducts(public_products, hidden, featured_res.data),
  });
}
