"use client";

import type { ChangeEvent, ClipboardEvent } from "react";
import { WarningIcon } from "@/shared/ui/icons";
import form from "@/shared/ui/form.module.css";
import { clampToLimit, countChars } from "../schemas";
import styles from "./CountedField.module.css";

type Props = {
  label: string;
  name: string;
  value: string;
  onValueChange: (value: string) => void;
  min: number;
  max: number;
  error?: string;
  multiline?: boolean;
  rows?: number;
  hidden?: boolean;
};

type TextElement = HTMLInputElement | HTMLTextAreaElement;

/**
 * Etiketinde sınırı yazan, anlık sayaçlı metin alanı (AC-1.1.1-03, AC-1.1.1-04).
 * - Sayaç kırpılmış metnin karakter sayısını gösterir; boşluk ve noktalama dahildir.
 * - Sınır kırpılmış uzunluğa uygulanır; HTML `maxLength` ham metni saydığı için kullanılmaz
 *   (baştaki boşluk yüzünden son harf sessizce kesilirdi).
 *   · Yazarken: sınırı aşan değişiklik kabul edilmez, metin olduğu gibi kalır.
 *   · Yapıştırırken: yapıştırılan metin kalan yere sığacak kadar alınır.
 * shared/ui/TextField yalnızca input desteklediği ve sayacı olmadığı için feature içinde tutuldu.
 */
export function CountedField({
  label,
  name,
  value,
  onValueChange,
  min,
  max,
  error,
  multiline = false,
  rows = 8,
  hidden,
}: Props) {
  const inputId = name;
  const counterId = `${inputId}-counter`;
  const errorId = `${inputId}-error`;
  const describedBy = error ? `${counterId} ${errorId}` : counterId;
  const count = countChars(value);

  function handleChange(e: ChangeEvent<TextElement>) {
    const next = e.target.value;
    // Sınırdayken yazılan karakter reddedilir; silme ve sınır içi değişiklikler geçer.
    if (countChars(next) > max && countChars(next) > count) return;
    onValueChange(clampToLimit(next, max));
  }

  function handlePaste(e: ClipboardEvent<TextElement>) {
    const el = e.currentTarget;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const before = value.slice(0, start);
    const after = value.slice(end);
    const pasted = e.clipboardData.getData("text");
    if (countChars(before + pasted + after) <= max) return; // tarayıcı normal yapıştırsın

    e.preventDefault();
    const room = Math.max(max - countChars(before + after), 0);
    const inserted = [...pasted].slice(0, room).join("");
    onValueChange(clampToLimit(before + inserted + after, max));
    const caret = start + inserted.length;
    requestAnimationFrame(() => el.setSelectionRange(caret, caret));
  }

  const shared = {
    id: inputId,
    name,
    value,
    onChange: handleChange,
    onPaste: handlePaste,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
  };

  return (
    // `hidden` niteliği .field'ın display kuralına yenilir; alan gizlense de form verisinde kalmalı.
    <div className={hidden ? `${form.field} ${styles.hidden}` : form.field}>
      <div className={styles.label_row}>
        <label htmlFor={inputId}>
          {label} ({min}–{max.toLocaleString("tr-TR")} karakter)
        </label>
        {/* Sayaç aria-describedby ile odakta okunur; her tuşta duyurulmaz. */}
        <span id={counterId} className={styles.counter}>
          {count}/{max}
        </span>
      </div>
      {multiline ? <textarea rows={rows} {...shared} /> : <input type="text" {...shared} />}
      {count >= max ? (
        <p role="status" className={form.help}>
          Azami karakter sayısına ulaşıldı.
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className={form.error}>
          <WarningIcon size={16} />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}
