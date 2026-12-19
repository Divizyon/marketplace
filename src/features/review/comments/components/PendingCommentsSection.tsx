import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Notice } from "@/shared/ui/Notice";
import { listPendingComments } from "../rpc";
import { CommentModerationTable } from "./CommentModerationTable";

export const COMMENT_MODERATION_REQUIRED = "Yorumları onaylama yetkin yok.";

/**
 * Yorumlar sayfasının içeriği (T-154). Panel Program Ekibi'ne açıktır (layout); yorum onaylama
 * izni (`product_comments/moderate`) RPC'de denetlenir, yoksa yetkisiz mesajı gösterilir.
 */
export async function PendingCommentsSection() {
  const result = await listPendingComments();
  if (!result.ok) {
    return (
      <ErrorMessage
        message={result.kind === "forbidden" ? COMMENT_MODERATION_REQUIRED : result.error}
      />
    );
  }
  if (result.data.length === 0) return <Notice tone="info">Onay bekleyen yorum yok.</Notice>;
  return <CommentModerationTable comments={result.data} />;
}
