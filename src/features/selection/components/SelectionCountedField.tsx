"use client";

import type { ChangeEvent } from "react";
import { WarningIcon } from "@/shared/ui/icons";
import form from "@/shared/ui/form.module.css";
import { clampToLimit, countChars } from "../schemas";
import styles from "./SelectionCountedField.module.css";

type Props = {
  label: string;
  name: string;
  value: string;
  onValueChange: (value: string) => void;
  max: number;
  /** Etikette sınır olarak yazılır ("3–100 karakter"); yoksa "en fazla N karakter". */
  min?: number;
  required?: boolean;
  error?: string;
  multiline?: boolean;
  rows?: number;
};

/**
 * Anlık sayaçlı metin alanı (AC-4.1.1-02). Sayaç kırpılmış metnin karakter sayısını gösterir.
 * Sınırı aşan yazım ve yapıştırma sondan kesilir; sunucu yine de sınırı ayrıca doğrular (AC-4.1.1-04).
 * Ürün formundaki CountedField'ın eşidir; feature'lar arası import yasak olduğu için burada tutuldu
 * (ortak bileşene taşınması ayrı task).
 */
export function SelectionCountedField({
  label,
  name,
  value,
  onValueChange,
  max,
  min,
  required,
  error,
  multiline = false,
  rows = 4,
}: Props) {
  const inputId = name;
  const counterId = `${inputId}-counter`;
  const errorId = `${inputId}-error`;
  const count = countChars(value);
  const limit = min ? `${min}–${max} karakter` : `en fazla ${max} karakter`;

  function handleChange(e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    onValueChange(clampToLimit(e.target.value, max));
  }

  const shared = {
    id: inputId,
    name,
    value,
    required,
    onChange: handleChange,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${counterId} ${errorId}` : counterId,
  };

  return (
    <div className={form.field}>
      <div className={styles.label_row}>
        <label htmlFor={inputId}>
          {label} ({limit}){required ? <span aria-hidden="true"> *</span> : null}
        </label>
        {/* Sayaç aria-describedby ile odakta okunur; her tuşta duyurulmaz. */}
        <span id={counterId} className={styles.counter}>
          {count}/{max}
        </span>
      </div>
      {multiline ? <textarea rows={rows} {...shared} /> : <input type="text" {...shared} />}
      {error ? (
        <p id={errorId} className={form.error}>
          <WarningIcon size={16} />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}
