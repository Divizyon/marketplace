"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { formatDate } from "@/shared/format";
import { Button } from "@/shared/ui/Button";
import { WarningIcon } from "@/shared/ui/icons";
import form from "@/shared/ui/form.module.css";
import { ShowMore } from "@/shared/ui/ShowMore";
import table from "@/shared/ui/table.module.css";
import { reviewProductComment } from "../actions";
import type { PendingComment } from "../rpc";
import styles from "./CommentModerationTable.module.css";

/**
 * Onay bekleyen yorumlar tablosu (T-154): Ürün, Yorum, Yazan, Tarih, işlem. "Onayla" yorumu
 * yayımlar. "Reddet" satırda isteğe bağlı gerekçe alanını açar; kırmızı "Reddet" kararı verir,
 * "Vazgeç" kapatır. Karar sonrası liste sunucudan yenilenir.
 */
export function CommentModerationTable({ comments }: { comments: readonly PendingComment[] }) {
  return (
    <div className={table.wrap}>
      <table className={table.table}>
        <caption className="visually_hidden">Onay bekleyen yorumlar</caption>
        <thead>
          <tr>
            <th scope="col">Ürün</th>
            <th scope="col">Yorum</th>
            <th scope="col">Yazan</th>
            <th scope="col">Tarih</th>
            <th scope="col">
              <span className="visually_hidden">İşlem</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <ShowMore as="tr" colSpan={5} noun="yorum">
            {comments.map((comment) => (
              <CommentRow key={comment.id} comment={comment} />
            ))}
          </ShowMore>
        </tbody>
      </table>
    </div>
  );
}

function CommentRow({ comment }: { comment: PendingComment }) {
  const router = useRouter();
  const reasonId = useId();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const decide = (decision: "approved" | "rejected") =>
    start(async () => {
      setError(null);
      const result = await reviewProductComment(
        comment.id,
        decision,
        decision === "rejected" ? reason : undefined,
      );
      if (!result.ok) setError(result.error);
      router.refresh();
    });

  return (
    <tr>
      <th scope="row" className={styles.product}>
        {comment.productSlug ? (
          <Link href={`/showcase/${comment.productSlug}`}>{comment.productName}</Link>
        ) : (
          comment.productName
        )}
      </th>
      <td className={styles.body}>
        <p>{comment.body}</p>
        {rejecting ? (
          <div className={`${form.field} ${styles.reason}`}>
            <label htmlFor={reasonId}>Gerekçe (isteğe bağlı)</label>
            <input
              id={reasonId}
              type="text"
              maxLength={500}
              placeholder="Yalnız yazanına görünür"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            <div className={styles.actions}>
              <Button
                compact
                className={styles.reject}
                disabled={pending}
                onClick={() => decide("rejected")}
              >
                Reddet
              </Button>
              <Button
                variant="text"
                compact
                disabled={pending}
                onClick={() => {
                  setRejecting(false);
                  setReason("");
                }}
              >
                Vazgeç
              </Button>
            </div>
          </div>
        ) : null}
        {error ? (
          <p className={form.error} role="alert">
            <WarningIcon size={16} />
            <span>{error}</span>
          </p>
        ) : null}
      </td>
      <td className={styles.nowrap}>{comment.authorName}</td>
      <td className={styles.date}>
        <time dateTime={comment.createdAt}>{formatDate(comment.createdAt)}</time>
      </td>
      <td className={styles.decision}>
        {rejecting ? null : (
          <div className={styles.actions}>
            <Button compact disabled={pending} onClick={() => decide("approved")}>
              Onayla
            </Button>
            <Button
              variant="secondary"
              compact
              disabled={pending}
              onClick={() => setRejecting(true)}
            >
              Reddet
            </Button>
          </div>
        )}
      </td>
    </tr>
  );
}
