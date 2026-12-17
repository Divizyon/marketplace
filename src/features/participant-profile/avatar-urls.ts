import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { SIGNED_URL_TTL_SECONDS } from "@/shared/product-images/signed-urls";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/** Profil fotoğraflarının özel bucket'ı (ortak katman; ziyaretçi okuması divizyon-veri #283). */
export const AVATAR_BUCKET = "avatars";

/**
 * Profil fotoğrafları için kısa ömürlü imzalı URL (T-111 · AC-7.1.1-01, T-113 · AC-7.1.3-03).
 * Ömür ürün görselleriyle aynıdır.
 *
 * Oturum: çağıranın istemcisidir (giriş yapan kullanıcı ya da ziyaretçi); secret key kullanılmaz.
 * Ziyaretçi imzayı yalnızca `marketplace.can_read_public_avatar` politikası izin verirse alır:
 * profil açık, hesap etkin, `show_photo` açık ve dosya kişinin güncel fotoğrafı (#283).
 * Anahtarlar `public_profiles.avatar_url` / `public_profile_collaborators.avatar_url`'den gelir;
 * görünümler fotoğrafı gizli kişide zaten `null` döndürür.
 *
 * Dönüş: her anahtar için imzalı URL ya da `null` (bileşen baş harflere döner). Hata fırlatmaz.
 */
export async function signAvatarKeys(
  supabase: SupabaseClient,
  keys: readonly string[],
): Promise<Map<string, string | null>> {
  const unique = [...new Set(keys)];
  const result = new Map<string, string | null>(unique.map((key) => [key, null]));
  if (unique.length === 0) return result;

  const { data, error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .createSignedUrls(unique, SIGNED_URL_TTL_SECONDS);
  if (error) console.error("[participant-profile] avatars createSignedUrls:", error.message);
  for (const item of data ?? []) {
    if (item.path && result.has(item.path)) {
      result.set(item.path, item.error ? null : item.signedUrl);
    }
  }
  return result;
}
