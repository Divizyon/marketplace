import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { signAvatarKeys } from "@/shared/participant-profile/avatar-urls";

export type Account = {
  /** "Ad Soyad"; okunamazsa ya da boşsa `null`, hesap görünümü e-postaya düşer. */
  name: string | null;
  /** İmzalı fotoğraf adresi; yoksa ya da imzalanamazsa `null` (robot avatar). */
  photo_url: string | null;
};

/**
 * Oturum kullanıcısının "Ad Soyad"ı ve fotoğrafı, `ortak.users`'tan kullanıcının kendi oturumuyla (RLS).
 * Kenar çubuğu, mobil Hesap sayfası ve sekme avatarı aynı istekte tek sonucu paylaşır (`cache`).
 * `user_id` çağıranın `getSessionUser()` ile aldığı oturum kullanıcısıdır.
 */
export const getAccount = cache(async (user_id: string): Promise<Account> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("ortak")
    .from("users")
    .select("name, surname, avatar_url")
    .eq("id", user_id)
    .maybeSingle();
  if (error) {
    console.error("[auth] users:", error.code, error.message);
    return { name: null, photo_url: null };
  }
  const key = data?.avatar_url;
  const photos = await signAvatarKeys(supabase, key ? [key] : []);
  return {
    name: `${data?.name ?? ""} ${data?.surname ?? ""}`.trim() || null,
    photo_url: key ? (photos.get(key) ?? null) : null,
  };
});
