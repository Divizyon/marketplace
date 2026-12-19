"use server";

import { requireProgramTeam } from "@/lib/auth/permissions";
import { callReviewProductComment } from "./rpc";

export type ReviewCommentResult = { ok: true } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REASON_MAX = 500;

const MESSAGES = {
  invalid: "Karar isteği geçersiz.",
  reason: `Gerekçe en fazla ${REASON_MAX} karakter olabilir.`,
  conflict: "Bu yorum artık onay beklemiyor; liste yenilendi.",
  forbidden: "Yorum onaylama yetkin yok.",
  rpc: "Karar kaydedilemedi. Tekrar dene.",
} as const;

/**
 * Bekleyen yorumu onaylar ya da reddeder (T-154). Önce Program Ekibi yetkisi (`lib/auth`), sonra
 * RPC `product_comments/moderate` iznini denetler. Gerekçe isteğe bağlıdır, yalnız retle gönderilir,
 * düz metin olarak saklanır ve yalnız yazana görünür. Karar yalnız bekleyen yoruma yazılır: aynı
 * anda iki karar verilirse ikincisi `conflict` alır. Bildirim gönderilmez.
 */
export async function reviewProductComment(
  commentId: unknown,
  decision: unknown,
  reason?: unknown,
): Promise<ReviewCommentResult> {
  if (
    typeof commentId !== "string" ||
    !UUID.test(commentId) ||
    (decision !== "approved" && decision !== "rejected") ||
    (reason !== undefined && reason !== null && typeof reason !== "string")
  ) {
    return { ok: false, error: MESSAGES.invalid };
  }
  const trimmed = typeof reason === "string" ? reason.trim() : "";
  if (decision === "approved" && trimmed) return { ok: false, error: MESSAGES.invalid };
  if ([...trimmed].length > REASON_MAX) return { ok: false, error: MESSAGES.reason };

  await requireProgramTeam();

  const result = await callReviewProductComment(commentId, decision, trimmed || null);
  if (result.ok) return result;
  return { ok: false, error: MESSAGES[result.kind] };
}
