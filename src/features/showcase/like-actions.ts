"use server";

import { getSessionUser } from "@/lib/auth/session";
import { engagementDb } from "./engagement-db";

export type LikeActionResult =
  | { ok: true; liked: boolean }
  | { ok: false; reason: "signin" | "invalid" | "unavailable" | "failed"; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// "use server" dosyası yalnız async fonksiyon dışa verir; metinler burada kalır.
const LIKE_ERRORS = {
  signin: "Beğenmek için giriş yap.",
  invalid: "Beğeni isteği geçersiz.",
  unavailable: "Bu ürün şu an beğenilemiyor.",
  failed: "Beğeni kaydedilemedi. Tekrar dene.",
} as const;

/**
 * Ürünü beğenir (`liked: true`) ya da beğeniyi geri alır (T-152). Oturum sunucuda doğrulanır;
 * kişi başı tek beğeni ve "yalnız Yayında ürün" kuralı veritabanındadır (PK + RLS). `user_id`
 * gönderilmez (varsayılan `auth.uid()`). Mükerrer tıklama hata değildir: zaten beğenilmiş ürüne
 * ekleme (23505) ve zaten geri alınmış beğeniyi silme sonuçta istenen durumdur.
 */
export async function setProductLike(
  productId: unknown,
  liked: unknown,
): Promise<LikeActionResult> {
  if (typeof productId !== "string" || !UUID.test(productId) || typeof liked !== "boolean") {
    return { ok: false, reason: "invalid", error: LIKE_ERRORS.invalid };
  }
  if (!(await getSessionUser())) {
    return { ok: false, reason: "signin", error: LIKE_ERRORS.signin };
  }

  const db = await engagementDb();
  const { error } = liked
    ? await db.from("product_likes").insert({ product_id: productId })
    : await db.from("product_likes").delete().eq("product_id", productId);

  if (!error || (liked && error.code === "23505")) return { ok: true, liked };
  console.error("[showcase] setProductLike:", error.code, error.message);
  // 42501: RLS reddetti, ürün Yayında değil (yayından kalktı, arşivlendi ya da silindi).
  if (error.code === "42501") {
    return { ok: false, reason: "unavailable", error: LIKE_ERRORS.unavailable };
  }
  return { ok: false, reason: "failed", error: LIKE_ERRORS.failed };
}
