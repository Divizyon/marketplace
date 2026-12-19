"use server";

import { isProgramTeam } from "@/lib/auth/permissions";
import { getSessionUser } from "@/lib/auth/session";
import { parseCommentBody } from "./comment-rules";
import { engagementDb } from "./engagement-db";

export type CommentActionResult = { ok: true } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIGNIN = "Yorum için giriş yap.";
const INVALID = "Yorum isteği geçersiz.";
const REASON_MAX = 500;
/** #305 sözleşmesi: son 24 saatte 10 yorumu aşan ekleme 54000 + bu hint ile reddedilir. */
const DAILY_LIMIT_HINT = "comment_daily_limit";
const COMMENT_DAILY_LIMIT_MESSAGE = "Bugün en fazla 10 yorum yazabilirsin.";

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
  // #305 sözleşmesi: günlük sınır (54000, hint `comment_daily_limit`).
  if (error.code === "54000" && (error.hint ?? "").trim() === DAILY_LIMIT_HINT) {
    return { ok: false, error: COMMENT_DAILY_LIMIT_MESSAGE };
  }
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

const REMOVE_MESSAGES = {
  reason: `Gerekçe en fazla ${REASON_MAX} karakter olabilir.`,
  forbidden: "Yorum kaldırma yetkin yok.",
  conflict: "Bu yorum artık yayında değil; sayfa yenilendi.",
  failed: "Yorum kaldırılamadı. Tekrar dene.",
} as const;

/**
 * Program Ekibi ürün sayfasında onaylı bir yorumu kaldırır (PO geri bildirimi, T-154). Önce oturum,
 * sonra Program Ekibi yetkisi (`lib/auth`), son olarak RPC `product_comments/moderate` iznini
 * denetler. #305 sözleşmesi: `review_product_comment(id, 'rejected', reason)` onaylı yorumu
 * `rejected` yapar; yorum artık onaylı değilse `null` döner (`conflict`). Gerekçe isteğe bağlıdır,
 * düz metin saklanır ve yalnız yazana görünür. Bildirim gönderilmez.
 */
export async function removeApprovedComment(
  commentId: unknown,
  reason?: unknown,
): Promise<CommentActionResult> {
  if (
    typeof commentId !== "string" ||
    !UUID.test(commentId) ||
    (reason !== undefined && reason !== null && typeof reason !== "string")
  ) {
    return { ok: false, error: INVALID };
  }
  const trimmed = typeof reason === "string" ? reason.trim() : "";
  if ([...trimmed].length > REASON_MAX) return { ok: false, error: REMOVE_MESSAGES.reason };
  if (!(await getSessionUser())) return { ok: false, error: SIGNIN };

  try {
    if (!(await isProgramTeam())) return { ok: false, error: REMOVE_MESSAGES.forbidden };
  } catch (error) {
    console.error("[showcase] removeApprovedComment yetki:", error);
    return { ok: false, error: REMOVE_MESSAGES.failed };
  }

  const db = await engagementDb();
  const { data, error } = await db.rpc("review_product_comment", {
    p_comment_id: commentId,
    p_decision: "rejected",
    p_reason: trimmed || null,
  });
  if (error) {
    console.error("[showcase] removeApprovedComment:", error.code, error.message);
    if (error.code === "42501") return { ok: false, error: REMOVE_MESSAGES.forbidden };
    if (error.code === "22023") return { ok: false, error: INVALID };
    return { ok: false, error: REMOVE_MESSAGES.failed };
  }
  if (!data) return { ok: false, error: REMOVE_MESSAGES.conflict };
  return { ok: true };
}
