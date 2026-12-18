import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

/*
 * Yorum onayı RPC'leri (T-154 · divizyon-veri `sema/marketplace-begeni-yorum`, migration
 * 20261218210300; docs/marketplace/begeni-yorum.md):
 *
 * list_pending_product_comments() → bekleyen yorumlar (Yayında ürünlerde), eskiden yeniye
 * review_product_comment(p_comment_id uuid, p_decision text, p_reason text default null) → timestamptz | null
 *
 * Yetki: ortak.has_permission('marketplace', 'product_comments', 'moderate'); yetkisizde 42501.
 * `null`: yorum artık bekleyen değil ya da silinmiş, hiçbir şey yazılmadı. 22023: geçersiz karar,
 * onayla birlikte gerekçe ya da 500 karakteri aşan gerekçe.
 *
 * Yerel tip: bu fonksiyonlar henüz üretilen tipte yok.
 * TODO(T-154): migration dev'e uygulanıp `npm run db:types` yenilenince yerel tip silinecek.
 */
type CommentModerationFunctions = {
  list_pending_product_comments: {
    Args: Record<PropertyKey, never>;
    Returns: {
      id: string;
      product_id: string;
      product_name: string | null;
      product_slug: string | null;
      author_id: string;
      author_name: string | null;
      author_surname: string | null;
      body: string;
      created_at: string;
    }[];
  };
  review_product_comment: {
    Args: { p_comment_id: string; p_decision: string; p_reason?: string | null };
    Returns: string | null;
  };
};

type DatabaseWithCommentModeration = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Functions"> & {
    Functions: Database["marketplace"]["Functions"] & CommentModerationFunctions;
  };
};

async function db() {
  const supabase = await createClient();
  return (supabase as unknown as SupabaseClient<DatabaseWithCommentModeration>).schema(
    "marketplace",
  );
}

/** Onay bekleyen yorum. Yazarın kimliği ve e-postası taşınmaz; yalnız görünen adı. */
export type PendingComment = {
  id: string;
  productName: string;
  productSlug: string | null;
  authorName: string;
  body: string;
  createdAt: string;
};

export type PendingCommentsResult =
  | { ok: true; data: PendingComment[] }
  | { ok: false; kind: "forbidden" }
  | { ok: false; kind: "error"; error: string };

const ANONYMOUS_AUTHOR = "Divizyon katılımcısı";

function authorName(name: string | null, surname: string | null) {
  const full = [name, surname]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
  return full || ANONYMOUS_AUTHOR;
}

/** Bekleyen yorumlar; `moderate` izni yoksa `forbidden` (42501). */
export async function listPendingComments(): Promise<PendingCommentsResult> {
  const { data, error } = await (await db()).rpc("list_pending_product_comments");
  if (error) {
    if (error.code === "42501") return { ok: false, kind: "forbidden" };
    console.error("[review] listPendingComments:", error.code, error.message);
    return { ok: false, kind: "error", error: "Onay bekleyen yorumlar şu an yüklenemiyor." };
  }
  return {
    ok: true,
    data: (Array.isArray(data) ? data : []).map((row) => ({
      id: row.id,
      productName: row.product_name?.trim() || "Adsız ürün",
      productSlug: row.product_slug,
      authorName: authorName(row.author_name, row.author_surname),
      body: row.body,
      createdAt: row.created_at,
    })),
  };
}

/**
 * İnceleme sekmesindeki sayı; izin yoksa ya da okunamazsa `null` (rozet çizilmez). Paneli hiçbir
 * durumda düşürmez: her inceleme sayfasının kabuğunda çağrılır.
 */
export async function countPendingComments(): Promise<number | null> {
  try {
    const result = await listPendingComments();
    return result.ok ? result.data.length : null;
  } catch (error) {
    console.error("[review] countPendingComments:", error);
    return null;
  }
}

export type ReviewCommentRpcResult =
  { ok: true } | { ok: false; kind: "conflict" | "forbidden" | "invalid" | "rpc" };

export async function callReviewProductComment(
  commentId: string,
  decision: "approved" | "rejected",
  reason: string | null,
): Promise<ReviewCommentRpcResult> {
  const { data, error } = await (
    await db()
  ).rpc("review_product_comment", {
    p_comment_id: commentId,
    p_decision: decision,
    p_reason: reason,
  });
  if (error) {
    if (error.code === "42501") return { ok: false, kind: "forbidden" };
    if (error.code === "22023") return { ok: false, kind: "invalid" };
    console.error("[review] review_product_comment:", error.code, error.message);
    return { ok: false, kind: "rpc" };
  }
  return data ? { ok: true } : { ok: false, kind: "conflict" };
}
