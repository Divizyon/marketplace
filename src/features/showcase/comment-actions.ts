"use server";

import { getSessionUser } from "@/lib/auth/session";
import { parseCommentBody } from "./comment-rules";
import { engagementDb } from "./engagement-db";

export type CommentActionResult = { ok: true } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIGNIN = "Yorum için giriş yap.";
const INVALID = "Yorum isteği geçersiz.";

/**
 * Yayındaki ürüne yorum yazar (T-154). Oturum sunucuda doğrulanır, metin çalışma anında kırpılıp
 * 2–1000 karakterle sınanır. Yorum `pending` başlar (veritabanı tetikleyicisi); yazar kimliği
 * gönderilmez (`auth.uid()`). Yanıt, düzenleme ve bildirim yoktur.
 */
export async function submitProductComment(
  productId: unknown,
  body: unknown,
): Promise<CommentActionResult> {
  if (typeof productId !== "string" || !UUID.test(productId)) return { ok: false, error: INVALID };
  const parsed = parseCommentBody(body);
  if (!parsed.ok) return parsed;
  if (!(await getSessionUser())) return { ok: false, error: SIGNIN };

  const db = await engagementDb();
  const { error } = await db
    .from("product_comments")
    .insert({ product_id: productId, body: parsed.body });
  if (!error) return { ok: true };

  console.error("[showcase] submitProductComment:", error.code, error.message);
  // 42501: RLS reddetti, ürün artık Yayında değil.
  if (error.code === "42501") return { ok: false, error: "Bu ürüne şu an yorum yazılamıyor." };
  return { ok: false, error: "Yorum gönderilemedi. Tekrar dene." };
}

/**
 * Yazanın kendi yorumunu siler (yumuşak silme; bekleyen, reddedilen ya da onaylı). Sahiplik
 * kontrolü RPC'dedir: başkasının ya da zaten silinmiş yorumda `false` döner, hiçbir şey değişmez.
 */
export async function deleteOwnProductComment(commentId: unknown): Promise<CommentActionResult> {
  if (typeof commentId !== "string" || !UUID.test(commentId)) return { ok: false, error: INVALID };
  if (!(await getSessionUser())) return { ok: false, error: SIGNIN };

  const db = await engagementDb();
  const { data, error } = await db.rpc("delete_own_product_comment", { p_comment_id: commentId });
  if (error) {
    console.error("[showcase] deleteOwnProductComment:", error.code, error.message);
    return { ok: false, error: "Yorum silinemedi. Tekrar dene." };
  }
  if (data !== true) return { ok: false, error: "Yorum bulunamadı ya da zaten silinmiş." };
  return { ok: true };
}
