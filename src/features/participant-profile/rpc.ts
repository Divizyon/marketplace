/**
 * T-109/T-110 profil görünürlüğü ve gizlilik veritabanı erişimi (`marketplace.profiles`,
 * `profile_hidden_products`, `profile_featured_products`; divizyon-veri #255).
 *
 * Tipler `@/lib/database.types`'tan gelir (divizyon-veri #255, dev #157).
 *
 * Yazma `upsert` ile yapılmaz: PostgREST upsert'i gönderilen bütün kolonları `ON CONFLICT DO
 * UPDATE SET`'e koyar, #255'te `user_id` için UPDATE kolon izni yoktur. Önce güncelleme denenir,
 * satır yoksa eklenir (actions.ts).
 */
import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";
import type { ProfileSettings, ProfileSettingsPatch } from "./types";

type ServerClient = Awaited<ReturnType<typeof createClient>>;
type DbResult<T> = { data: T; error: PostgrestError | null };
type ProfileInsert = Database["marketplace"]["Tables"]["profiles"]["Insert"];

const SETTINGS_COLUMNS =
  "is_public, headline, bio, show_photo, show_periods, show_badges, show_collaborators, show_timeline, accepts_contact_requests";

function marketplace(supabase: ServerClient) {
  return supabase.schema("marketplace");
}

/** Oturum sahibinin profil satırı; satır yoksa `data: null` (profil kapalı). RLS: yalnız sahibi. */
export async function readProfileSettings(
  supabase: ServerClient,
  user_id: string,
): Promise<DbResult<ProfileSettings | null>> {
  const { data, error } = await marketplace(supabase)
    .from("profiles")
    .select(SETTINGS_COLUMNS)
    .eq("user_id", user_id)
    .maybeSingle();
  return { data: data ?? null, error };
}

/** Kullanıcının "Bu üründe adım görünmesin" işaretli ürünleri (T-110). */
export async function listHiddenProductIds(
  supabase: ServerClient,
  user_id: string,
): Promise<DbResult<string[]>> {
  const { data, error } = await marketplace(supabase)
    .from("profile_hidden_products")
    .select("product_id")
    .eq("user_id", user_id);
  return { data: (data ?? []).map((row) => row.product_id), error };
}

/** Öne çıkan ürünler ve sıraları (T-110'da yazılır). */
export async function listFeaturedProducts(
  supabase: ServerClient,
  user_id: string,
): Promise<DbResult<{ product_id: string; position: number }[]>> {
  const { data, error } = await marketplace(supabase)
    .from("profile_featured_products")
    .select("product_id, position")
    .eq("user_id", user_id);
  return { data: data ?? [], error };
}

/**
 * Profil ayarlarından verilenleri günceller (`is_public` ya da bir `show_*` bölümü); satır yoksa boş
 * dizi döner. İzin kaydını tetikleyici yazar; yalnız değişen kolon kaydedilir.
 */
export async function updateProfileSettings(
  supabase: ServerClient,
  user_id: string,
  patch: ProfileSettingsPatch,
): Promise<DbResult<{ user_id: string }[]>> {
  const { data, error } = await marketplace(supabase)
    .from("profiles")
    .update(patch)
    .eq("user_id", user_id)
    .select("user_id");
  return { data: data ?? [], error };
}

/**
 * Profil satırını varsayılanlarla ve verilen ayarlarla oluşturur. `short_code` gönderilmez:
 * `profiles_assign_short_code` trigger'ı atar, sahibinin bu kolona insert izni yoktur
 * (divizyon-veri 20261216203100). Üretilen tip default'u kaldırılan kolonu zorunlu gösterdiği için
 * yük `ProfileInsert` olarak işaretlenir.
 */
export async function insertProfileSettings(
  supabase: ServerClient,
  user_id: string,
  patch: ProfileSettingsPatch,
): Promise<{ error: PostgrestError | null }> {
  const { error } = await marketplace(supabase)
    .from("profiles")
    .insert({ user_id, ...patch } as ProfileInsert);
  return { error };
}

/** "Bu üründe adım görünmesin" işaretler. Üyelik bileşik yabancı anahtarla zorunlu (23503). */
export async function insertHiddenProduct(
  supabase: ServerClient,
  user_id: string,
  product_id: string,
): Promise<{ error: PostgrestError | null }> {
  const { error } = await marketplace(supabase)
    .from("profile_hidden_products")
    .insert({ user_id, product_id });
  return { error };
}

/** "Bu üründe adım görünmesin" işaretini kaldırır; satır yoksa sessizce hiçbir şey yapmaz. */
export async function deleteHiddenProduct(
  supabase: ServerClient,
  user_id: string,
  product_id: string,
): Promise<{ error: PostgrestError | null }> {
  const { error } = await marketplace(supabase)
    .from("profile_hidden_products")
    .delete()
    .eq("user_id", user_id)
    .eq("product_id", product_id);
  return { error };
}

/**
 * Öne çıkan ürünleri verilen sırayla yeniden yazar (T-111). Sıra değişikliğinde `(user_id, position)`
 * benzersizliği ayrı isteklerde ertelenemediği için önce kullanıcının bütün satırları silinir, sonra
 * yeni liste tek `insert` ile eklenir. İkinci adım hata verirse seçim boş kalır; çağıran hatayı
 * gösterir, kullanıcı tekrar kaydeder. RLS yalnız sahibine, bileşik yabancı anahtar yalnız üyesi
 * olunan ürüne izin verir.
 */
export async function replaceFeaturedProducts(
  supabase: ServerClient,
  user_id: string,
  product_ids: readonly string[],
): Promise<{ error: PostgrestError | null }> {
  const removed = await marketplace(supabase)
    .from("profile_featured_products")
    .delete()
    .eq("user_id", user_id);
  if (removed.error || product_ids.length === 0) return { error: removed.error };

  const { error } = await marketplace(supabase)
    .from("profile_featured_products")
    .insert(product_ids.map((product_id, index) => ({ user_id, product_id, position: index + 1 })));
  return { error };
}

/**
 * Verilen ürünlerden öne çıkarılabilenler (T-111): kullanıcının üyesi olduğu, Yayında ve adını
 * gizlemediği ürünler. Okumalardan biri hata verirse `error` dolu döner.
 */
export async function listEligibleFeaturedProductIds(
  supabase: ServerClient,
  user_id: string,
  product_ids: readonly string[],
): Promise<DbResult<string[]>> {
  const db = marketplace(supabase);
  const [members, published, hidden] = await Promise.all([
    db
      .from("product_members")
      .select("product_id")
      .eq("user_id", user_id)
      .in("product_id", product_ids),
    db.from("public_products").select("id").eq("status", "published").in("id", product_ids),
    db
      .from("profile_hidden_products")
      .select("product_id")
      .eq("user_id", user_id)
      .in("product_id", product_ids),
  ]);
  const error = members.error ?? published.error ?? hidden.error;
  if (error) return { data: [], error };

  const member_ids = new Set((members.data ?? []).map((m) => m.product_id));
  const hidden_ids = new Set((hidden.data ?? []).map((h) => h.product_id));
  const data = (published.data ?? []).flatMap(({ id }) =>
    id && member_ids.has(id) && !hidden_ids.has(id) ? [id] : [],
  );
  return { data, error: null };
}
