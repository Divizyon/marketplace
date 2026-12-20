import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/**
 * Oturum kullanıcısının "Ad Soyad"ı, `ortak.users`'tan kullanıcının kendi oturumuyla (RLS).
 * Kenar çubuğu, mobil Hesap sayfası ve sekme avatarı aynı istekte tek sonucu paylaşır (`cache`).
 * Okunamazsa ya da ad boşsa `null`: hesap görünümü e-postaya düşer.
 * `user_id` çağıranın `getSessionUser()` ile aldığı oturum kullanıcısıdır.
 */
export const getAccountName = cache(async (user_id: string): Promise<string | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("ortak")
    .from("users")
    .select("name, surname")
    .eq("id", user_id)
    .maybeSingle();
  if (error) {
    console.error("[auth] users:", error.code, error.message);
    return null;
  }
  return `${data?.name ?? ""} ${data?.surname ?? ""}`.trim() || null;
});
