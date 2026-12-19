import "server-only";
import { fail, ok, type Result } from "@/shared/result";
import { commentAuthorName } from "./comment-rules";
import { engagementDb } from "./engagement-db";

/** Herkese görünen, onaylanmış yorum. */
export type PublicComment = { id: string; body: string; createdAt: string; authorName: string };

/** Yazanın kendi yorumu. Bekleyen ve reddedilen yalnız ona görünür; gerekçe yalnız retle gelir. */
export type OwnComment = {
  id: string;
  body: string;
  createdAt: string;
  status: "pending" | "approved" | "rejected";
  rejectReason: string | null;
};

export type ProductComments = { approved: PublicComment[]; own: OwnComment[] };

const LIMIT = 200;

/**
 * Ürün sayfasının yorumları (T-154). Onaylılar herkese açık `public_product_comments`'tan, en yeni
 * üstte; görünüm yalnız Yayında üründeki onaylı ve silinmemiş yorumları döndürür, kapalı profilde ad
 * alanları null gelir. Girişliyse kişinin kendi yorumları `product_comments`'tan (RLS yalnız kendi
 * silinmemiş satırlarını döndürür; `reviewed_by` okunmaz). E-posta hiçbir sorguda yoktur.
 */
export async function listProductComments(
  productId: string,
  signedIn: boolean,
): Promise<Result<ProductComments>> {
  const db = await engagementDb();
  const [approved, own] = await Promise.all([
    db
      .from("public_product_comments")
      .select("id, body, created_at, author_name, author_surname")
      .eq("product_id", productId)
      .order("created_at", { ascending: false })
      .limit(LIMIT),
    signedIn
      ? db
          .from("product_comments")
          .select("id, body, created_at, status, reject_reason")
          .eq("product_id", productId)
          .order("created_at", { ascending: false })
          .limit(LIMIT)
      : null,
  ]);

  if (approved.error) {
    console.error("[showcase] listProductComments:", approved.error.message);
    return fail("Yorumlar şu an yüklenemiyor.");
  }
  // Kendi yorumların okunamazsa onaylılar yine görünür.
  if (own?.error) console.error("[showcase] listProductComments kendi:", own.error.message);

  return ok({
    approved: (approved.data ?? []).flatMap((row) =>
      row.id && row.body && row.created_at
        ? [
            {
              id: row.id,
              body: row.body,
              createdAt: row.created_at,
              authorName: commentAuthorName(row.author_name, row.author_surname),
            },
          ]
        : [],
    ),
    own: (own && !own.error ? (own.data ?? []) : []).map((row) => ({
      id: row.id,
      body: row.body,
      createdAt: row.created_at,
      status: row.status,
      rejectReason: row.status === "rejected" ? row.reject_reason : null,
    })),
  });
}
