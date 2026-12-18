import "server-only";
import { createClient } from "@/lib/supabase/server";
import { signAvatarKeys } from "@/shared/participant-profile/avatar-urls";
import { fail, ok, type Result } from "@/shared/result";

export const PROFILE_CARD_DATA_ERROR = "Profil paylaşım kartı şu an oluşturulamıyor.";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Fotoğraf indirme sınırları: kart üretimi yavaş ya da büyük dosyada takılmaz. */
const PHOTO_TIMEOUT_MS = 5_000;
const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
const PHOTO_TYPES = new Set(["image/png", "image/jpeg"]);

export type ProfileCardData = {
  user_id: string;
  name: string;
  surname: string;
  headline: string | null;
  /** `show_photo` kapalıysa veya indirilemezse `null` (baş harfli avatar). */
  photo_data_url: string | null;
  /** Yalnız görünür (`public_profile_products`, gizlenmemiş) öne çıkan ürün sayısı. */
  featured_count: number;
  short_code: string;
};

async function loadAvatarDataUrl(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(PHOTO_TIMEOUT_MS),
    });
    const type = response.headers.get("content-type")?.split(";")[0].trim() ?? "";
    if (!response.ok || !PHOTO_TYPES.has(type)) return null;
    const length = Number(response.headers.get("content-length") ?? "0");
    if (length > PHOTO_MAX_BYTES) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.byteLength > PHOTO_MAX_BYTES) return null;
    return `data:${type};base64,${bytes.toString("base64")}`;
  } catch (error) {
    console.error("[participant-profile] card photo:", (error as Error).message);
    return null;
  }
}

/**
 * İndirilebilir paylaşım kartının verisi (T-116 · AC-7.2.4-01..03).
 * Yalnız `marketplace.public_profiles` ve `marketplace.public_profile_products` görünümlerini okur:
 * - Kapalı ya da pasif profilde `ok(null)` döner (404).
 * - `show_photo = false` iken `avatar_url` boş gelir (fotoğraf girmez).
 * - "Bu üründe adım görünmesin" işaretli ürün `public_profile_products`'ta yer almaz.
 * - E-posta hiçbir zaman seçilmez.
 */
export async function getProfileCardData(userId: string): Promise<Result<ProfileCardData | null>> {
  if (!UUID_PATTERN.test(userId)) return ok(null);

  const normalizedId = userId.toLowerCase();
  const supabase = await createClient();
  const db = supabase.schema("marketplace");

  const [profileRes, featuredRes] = await Promise.all([
    db
      .from("public_profiles")
      .select("user_id, name, surname, avatar_url, headline, short_code")
      .eq("user_id", normalizedId)
      .maybeSingle(),
    db
      .from("public_profile_products")
      .select("featured_position")
      .eq("user_id", normalizedId)
      .not("featured_position", "is", null),
  ]);

  if (profileRes.error) {
    console.error("[participant-profile] card public_profiles:", profileRes.error.message);
    return fail(PROFILE_CARD_DATA_ERROR);
  }
  if (featuredRes.error) {
    console.error("[participant-profile] card public_profile_products:", featuredRes.error.message);
    return fail(PROFILE_CARD_DATA_ERROR);
  }
  if (!profileRes.data?.user_id || !profileRes.data.short_code) {
    return ok(null);
  }

  let photoDataUrl: string | null = null;
  if (profileRes.data.avatar_url) {
    const signed = await signAvatarKeys(supabase, [profileRes.data.avatar_url]);
    const signedUrl = signed.get(profileRes.data.avatar_url);
    if (signedUrl) photoDataUrl = await loadAvatarDataUrl(signedUrl);
  }

  return ok({
    user_id: profileRes.data.user_id,
    name: profileRes.data.name ?? "",
    surname: profileRes.data.surname ?? "",
    headline: profileRes.data.headline,
    photo_data_url: photoDataUrl,
    featured_count: featuredRes.data?.length ?? 0,
    short_code: profileRes.data.short_code,
  });
}
