"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import dialogStyles from "@/shared/ui/dialog.module.css";
import form from "@/shared/ui/form.module.css";
import { removeApprovedComment } from "../comment-actions";
import styles from "./ProductComments.module.css";

const REASON_MAX = 500;

/**
 * Program Ekibi'nin onaylı yorumdaki "Kaldır"ı (PO geri bildirimi, T-154): onay penceresi açar
 * (DeleteCommentButton kalıbı), isteğe bağlı gerekçe alır. Vazgeç ve Esc hiçbir şey çağırmaz.
 * Kaldırılan yorum ürün sayfasından kalkar, yazanına "Yayımlanmadı" görünür; sayfa yenilenir.
 */
export function RemoveCommentButton({ commentId }: { commentId: string }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const reasonId = useId();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const remove = () =>
    start(async () => {
      const result = await removeApprovedComment(commentId, reason);
      if (!result.ok) {
        setError(result.error);
        router.refresh();
        return;
      }
      dialog.current?.close();
      router.refresh();
    });

  return (
    <>
      <Button
        variant="text"
        compact
        className={styles.delete}
        onClick={() => {
          setError(null);
          setReason("");
          dialog.current?.showModal();
        }}
      >
        Kaldır
      </Button>
      <dialog ref={dialog} aria-labelledby={titleId} className={dialogStyles.dialog}>
        <div className={dialogStyles.body}>
          <h2 id={titleId}>Yorumu kaldır</h2>
          <p>Yorum ürün sayfasından kalkar; yazanı onu &quot;Yayımlanmadı&quot; olarak görür.</p>
          <div className={form.field}>
            <label htmlFor={reasonId}>Gerekçe (isteğe bağlı)</label>
            <textarea
              id={reasonId}
              rows={3}
              maxLength={REASON_MAX}
              placeholder="Yalnız yazanına görünür"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
          {error ? <ErrorMessage message={error} /> : null}
          <div className={form.actions}>
            <Button variant="primary" disabled={pending} onClick={remove}>
              {pending ? "Kaldırılıyor…" : "Yorumu kaldır"}
            </Button>
            <Button variant="text" disabled={pending} onClick={() => dialog.current?.close()}>
              Vazgeç
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
