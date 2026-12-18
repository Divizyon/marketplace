"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import dialogStyles from "@/shared/ui/dialog.module.css";
import form from "@/shared/ui/form.module.css";
import { deleteOwnProductComment } from "../comment-actions";
import styles from "./ProductComments.module.css";

/**
 * Yazanın kendi yorumundaki "Sil" (T-154): onay penceresi açar (DeleteProductDialog kalıbı). Vazgeç
 * ve Esc hiçbir şey çağırmaz. Silinen yorum hiçbir yerde görünmez; sayfa yenilenir.
 */
export function DeleteCommentButton({ commentId }: { commentId: string }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const remove = () =>
    start(async () => {
      const result = await deleteOwnProductComment(commentId);
      if (!result.ok) {
        setError(result.error);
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
          dialog.current?.showModal();
        }}
      >
        Sil
      </Button>
      <dialog ref={dialog} aria-labelledby={titleId} className={dialogStyles.dialog}>
        <div className={dialogStyles.body}>
          <h2 id={titleId}>Yorumu sil</h2>
          <p>Yorumun silinir ve hiçbir yerde görünmez. Bu işlem geri alınamaz.</p>
          {error ? <ErrorMessage message={error} /> : null}
          <div className={form.actions}>
            <Button variant="primary" disabled={pending} onClick={remove}>
              {pending ? "Siliniyor…" : "Yorumu sil"}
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
