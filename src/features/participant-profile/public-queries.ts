import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { listPeriods } from "@/shared/periods/queries";
import { signPublicStorageKeys } from "@/shared/product-images/public-signed-urls";
import { fail, ok, type Result } from "@/shared/result";
import { listUnitCategories } from "@/shared/units/server";
import { signAvatarKeys } from "@/shared/participant-profile/avatar-urls";
import { buildProfileCollections, type ProfileCollection } from "./collections";
import {
  buildPublicProfilePage,
  type ProfileProductCard,
  type PublicProfile,
  type PublicProfilePage,
} from "./public-profile";

export const PUBLIC_PROFILE_ERROR = "Profil şu an yüklenemiyor. Sayfayı yenileyip tekrar dene.";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Kolonlar tek tek seçilir: e-posta ve telefon hiçbir sorguda yoktur (AC-7.1.1-02). */
const PROFILE_COLUMNS =
  "user_id, name, surname, avatar_url, headline, bio, show_periods, show_collaborators, show_timeline, accepts_contact_requests" as const;
const PRODUCT_COLUMNS =
  "id, slug, name, summary, category, maturity, platform, platforms, period_id, published_at" as const;
const COLLABORATOR_COLUMNS =
  "collaborator_id, name, surname, avatar_url, shared_product_count, position" as const;
const TIMELINE_COLUMNS =
  "product_id, kind, occurred_at, is_estimated, previous_maturity, new_maturity, previous_project_role, previous_role_label, project_role, role_label, period_name, period_starts_on, period_ends_on" as const;

function logError(source: string, message: string): void {
  console.error(`[participant-profile] ${source}:`, message);
}

/**
 * Herkese açık profil (T-111 · AC-7.1.1-01). Ziyaretçinin oturumuyla `public_profiles`'tan okunur.
 * Vitrine açık ürünü olmayan kişi (T-150) ve pasif hesap (PO 15 Ara; divizyon-veri #282) satır döndürmez:
 * sonuç `null`, sayfa 404 verir. Pasif hesap filtresi uygulamada tekrar yazılmaz.
 * Geçersiz kimlik veritabanına gitmeden `null` döner. Sayfa, metadata ve paylaşım görseli aynı
 * istekte sorguyu paylaşır (`cache`).
 */
export const getPublicProfile = cache(
  async (user_id: string): Promise<Result<PublicProfile | null>> => {
    if (!UUID_PATTERN.test(user_id)) return ok(null);

    const supabase = await createClient();
    const { data, error } = await supabase
      .schema("marketplace")
      .from("public_profiles")
      .select(PROFILE_COLUMNS)
      .eq("user_id", user_id.toLowerCase())
      .maybeSingle();

    if (error) {
      logError("public_profiles", error.message);
      return fail(PUBLIC_PROFILE_ERROR);
    }
    if (!data?.user_id) return ok(null);

    return ok({
      user_id: data.user_id,
      name: data.name ?? "",
      surname: data.surname ?? "",
      avatar_url: data.avatar_url,
      headline: data.headline,
      bio: data.bio,
      show_periods: data.show_periods === true,
      show_collaborators: data.show_collaborators === true,
      show_timeline: data.show_timeline === true,
      accepts_contact_requests: data.accepts_contact_requests === true,
    });
  },
);

/** Koleksiyon kapaklarının bucket'ı (`features/collection/cover-rules.ts` ile aynı). */
const COLLECTION_COVER_BUCKET = "marketplace-collection-covers";

/**
 * Kişinin ürünlerinin yer aldığı yayındaki koleksiyonlar (T-194). Görünümler taslak, kapalı ve süresi
 * dolmuş koleksiyonu döndürmez. Okunamazsa loglanır ve boş döner: profil koleksiyonsuz da açılır.
 */
async function readCollections(
  supabase: Awaited<ReturnType<typeof createClient>>,
  own_products: readonly ProfileProductCard[],
): Promise<ProfileCollection[]> {
  if (own_products.length === 0) return [];
  const db = supabase.schema("marketplace");
  const own_res = await db
    .from("public_collection_products")
    .select("collection_id")
    .in(
      "product_id",
      own_products.map((p) => p.product_id),
    );
  if (own_res.error) {
    logError("public_collection_products", own_res.error.message);
    return [];
  }
  const ids = [...new Set(own_res.data.flatMap((r) => (r.collection_id ? [r.collection_id] : [])))];
  if (ids.length === 0) return [];

  const [collections_res, members_res] = await Promise.all([
    db.from("public_collections").select("id, slug, title, cover_path").in("id", ids),
    db
      .from("public_collection_products")
      .select("collection_id, product_id")
      .in("collection_id", ids)
      .order("position"),
  ]);
  if (collections_res.error || members_res.error) {
    logError("collections", (collections_res.error ?? members_res.error)?.message ?? "");
    return [];
  }
  const cover_urls = await signPublicStorageKeys(
    collections_res.data.flatMap((c) => (c.cover_path ? [c.cover_path] : [])),
    COLLECTION_COVER_BUCKET,
  );
  return buildProfileCollections(collections_res.data, members_res.data, own_products, cover_urls);
}

/**
 * Profil sayfasının bütün verisi (T-111 · AC-7.1.1-01..04): profil, ürünler (rolüyle), öne çıkanlar
 * ve dönemler; `show_timeline` açıksa katkı zaman çizelgesi (T-112 · AC-7.1.2, `public_profile_timeline`;
 * gizlilik süzgeci görünümdedir). Ürünler `public_profile_products`'tan (gizlenen ürün dönmez), kart alanları
 * `public_products`'tan, kapaklar `public_product_images`'tan imzalanır (vitrin kuralı: yalnızca
 * Yayında ve Arşivlendi ürün). Okuma hatası `fail`, kapalı ya da olmayan profil `null` döner.
 *
 * `show_collaborators` açıksa "Birlikte çalıştıkları" (T-113, `public_profile_collaborators`) okunur;
 * kapalı ve pasif kişi, gizlenen ürün ve 8 kişi sınırı görünümdedir. Sayfa önbelleklenmez.
 * Birim kategori sözlüğünden, koleksiyonlar `public_collections`'tan gelir (T-194).
 * Profil ve kişi fotoğrafları `avatars` bucket'ından imzalanır (#283).
 */
export const getPublicProfilePage = cache(
  async (user_id: string): Promise<Result<PublicProfilePage | null>> => {
    const profile_res = await getPublicProfile(user_id);
    if (!profile_res.ok) return profile_res;
    if (!profile_res.data) return ok(null);
    const profile = profile_res.data;

    const supabase = await createClient();
    const db = supabase.schema("marketplace");

    const memberships_res = await db
      .from("public_profile_products")
      .select("product_id, status, role_label, featured_position")
      .eq("user_id", profile.user_id);
    if (memberships_res.error) {
      logError("public_profile_products", memberships_res.error.message);
      return fail(PUBLIC_PROFILE_ERROR);
    }
    const memberships = memberships_res.data;
    const product_ids = memberships.flatMap((m) => (m.product_id ? [m.product_id] : []));

    if (product_ids.length === 0) {
      // Ürünü olmayan kişinin koleksiyonu ve birlikte çalıştığı kimse yoktur; yalnızca fotoğraf imzalanır.
      const photos = await signAvatarKeys(supabase, profile.avatar_url ? [profile.avatar_url] : []);
      return ok({
        ...buildPublicProfilePage({
          profile,
          memberships: [],
          products: [],
          category_labels: new Map(),
          category_units: new Map(),
          platform_options: [],
          periods: [],
          covers: new Map(),
          timeline_rows: profile.show_timeline ? [] : null,
          photos,
          collaborator_rows: [],
        }),
        collections: [],
      });
    }

    const empty = Promise.resolve({ data: null, error: null });

    const [
      products_res,
      categories_res,
      platforms_res,
      covers_res,
      periods_res,
      timeline_res,
      collaborators_res,
    ] = await Promise.all([
      db.from("public_products").select(PRODUCT_COLUMNS).in("id", product_ids),
      listUnitCategories(),
      db.from("platforms").select("code, label").order("position"),
      db
        .from("public_product_images")
        .select("product_id, storage_key, kind")
        .in("kind", ["cover", "logo"])
        .in("product_id", product_ids),
      profile.show_periods ? listPeriods(supabase) : Promise.resolve(ok([])),
      profile.show_timeline
        ? db
            .from("public_profile_timeline")
            .select(TIMELINE_COLUMNS)
            .eq("user_id", profile.user_id)
            .in("product_id", product_ids)
        : empty,
      profile.show_collaborators
        ? db
            .from("public_profile_collaborators")
            .select(COLLABORATOR_COLUMNS)
            .eq("user_id", profile.user_id)
            .order("position")
        : empty,
    ]);

    const failed = [
      ["public_products", products_res.error],
      ["platforms", platforms_res.error],
      ["public_product_images", covers_res.error],
      ["public_profile_timeline", timeline_res.error],
      ["public_profile_collaborators", collaborators_res.error],
    ] as const;
    let has_error = false;
    for (const [source, error] of failed) {
      if (!error) continue;
      logError(source, error.message);
      has_error = true;
    }
    // listPeriods ve listUnitCategories hatayı kendisi loglar.
    if (has_error || !periods_res.ok || !categories_res.ok) return fail(PUBLIC_PROFILE_ERROR);

    // Üründe tek kapak vardır; yine de ilk kayıt esas alınır. İmzası üretilemeyen kapak `null`
    // döner, kart yer tutucu çizer.
    // Logo (T-156) ayrı tutulur: büyük kart kapağı gösterir, ikon logoyu tercih eder.
    const key_by_product = new Map<string, string>();
    const logo_by_product = new Map<string, string>();
    for (const { product_id, storage_key, kind } of covers_res.data ?? []) {
      if (!product_id || !storage_key) continue;
      const target = kind === "logo" ? logo_by_product : key_by_product;
      if (!target.has(product_id)) target.set(product_id, storage_key);
    }
    const collaborator_rows = collaborators_res.data ?? [];
    const avatar_keys = [profile.avatar_url, ...collaborator_rows.map((c) => c.avatar_url)].flatMap(
      (key) => (key ? [key] : []),
    );
    const [urls, photos] = await Promise.all([
      signPublicStorageKeys([...key_by_product.values(), ...logo_by_product.values()]),
      signAvatarKeys(supabase, avatar_keys),
    ]);
    const covers = new Map<string, string | null>();
    for (const [product_id, key] of key_by_product) covers.set(product_id, urls.get(key) ?? null);
    const logos = new Map<string, string | null>();
    for (const [product_id, key] of logo_by_product) logos.set(product_id, urls.get(key) ?? null);

    const page = buildPublicProfilePage({
      profile,
      memberships,
      products: products_res.data ?? [],
      category_labels: new Map(categories_res.data.map((c) => [c.code, c.label.trim()])),
      category_units: new Map(categories_res.data.map((c) => [c.code, c.unit])),
      platform_options: (platforms_res.data ?? []).flatMap(({ code, label }) =>
        label.trim() ? [{ code, label: label.trim() }] : [],
      ),
      periods: periods_res.data,
      covers,
      logos,
      timeline_rows: profile.show_timeline ? (timeline_res.data ?? []) : null,
      photos,
      collaborator_rows,
    });
    const own_products = [...page.featured, ...page.products, ...page.archived];
    return ok({ ...page, collections: await readCollections(supabase, own_products) });
  },
);
