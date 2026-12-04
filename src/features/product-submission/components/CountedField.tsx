"use client";

import type { ChangeEvent } from "react";
import { countChars } from "../schemas";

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

/**
 * Etiketinde sınırı yazan, anlık sayaçlı metin alanı (AC-1.1.1-03, AC-1.1.1-04).
 * - Sayaç kırpılmış metnin uzunluğunu gösterir; boşluk ve noktalama dahildir.
 * - `maxLength` azami sınırı yazarken ve yapıştırırken engeller; onChange'deki kesme ek güvencedir.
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

  const shared = {
    id: inputId,
    name,
    value,
    maxLength: max,
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onValueChange(e.target.value.slice(0, max)),
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
  };

  return (
    // `hidden` niteliği .field'ın display kuralına yenilir; alan gizlense de form verisinde kalmalı.
    <div className="field" style={hidden ? { display: "none" } : undefined}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem" }}>
        <label htmlFor={inputId}>
          {label} ({min}–{max.toLocaleString("tr-TR")} karakter)
        </label>
        <span id={counterId} className="muted" aria-live="polite">
          {countChars(value)}/{max}
        </span>
      </div>
      {multiline ? <textarea rows={rows} {...shared} /> : <input type="text" {...shared} />}
      {error ? (
        <p id={errorId} className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
