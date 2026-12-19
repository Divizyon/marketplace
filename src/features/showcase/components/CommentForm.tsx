"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/shared/ui/Button";
import { WarningIcon } from "@/shared/ui/icons";
import form from "@/shared/ui/form.module.css";
import { submitProductComment } from "../comment-actions";
import { COMMENT_MAX, commentLength, parseCommentBody } from "../comment-rules";
import styles from "./ProductComments.module.css";

/**
 * Yorum formu (T-154): yalnız girişte çizilir. Metin istemcide de aynı kuralla (2–1000) denetlenir;
 * asıl doğrulama server action'dadır. Gönderilen yorum onay bekler; sayfa yenilenince listenin
 * başında "Onay bekliyor" olarak görünür.
 */
export function CommentForm({ productId }: { productId: string }) {
  const router = useRouter();
  const id = useId();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const parsed = parseCommentBody(body);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    start(async () => {
      const result = await submitProductComment(productId, body);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setBody("");
      setError(null);
      router.refresh();
    });
  };

  return (
    <form className={`${form.form} ${styles.form}`} onSubmit={submit} noValidate>
      <div className={form.field}>
        <label htmlFor={id}>Yorumun</label>
        <textarea
          id={id}
          name="body"
          rows={3}
          maxLength={COMMENT_MAX}
          value={body}
          placeholder="Bu ürün hakkında ne düşünüyorsun?"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${errorId} ${helpId}` : helpId}
          onChange={(event) => {
            setBody(event.target.value);
            if (error) setError(null);
          }}
        />
        <p id={helpId} className={form.help}>
          Program Ekibi onayından sonra yayımlanır. {commentLength(body)}/{COMMENT_MAX}
        </p>
        {error ? (
          <p id={errorId} className={form.error}>
            <WarningIcon size={16} />
            <span>{error}</span>
          </p>
        ) : null}
      </div>
      <div className={form.actions}>
        <Button type="submit" disabled={pending}>
          {pending ? "Gönderiliyor…" : "Gönder"}
        </Button>
      </div>
    </form>
  );
}
