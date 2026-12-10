import type { InputHTMLAttributes } from "react";
import { WarningIcon } from "./icons";
import form from "./form.module.css";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  name: string;
  error?: string;
  /** Alanın altındaki yardım metni; hata varken hata metni yerini alır. */
  help?: string;
};

/** Etiketli input + erişilebilir alan hatası (DESIGN.md · Form alanı). */
export function TextField({ label, name, error, help, id, required, ...props }: Props) {
  const inputId = id ?? name;
  const errorId = `${inputId}-error`;
  const helpId = `${inputId}-help`;
  const describedBy = error ? errorId : help ? helpId : undefined;
  return (
    <div className={form.field}>
      <label htmlFor={inputId}>
        {label}
        {/* Görsel işaret; zorunluluğu ekran okuyucuya `required` bildirir, ad değişmez. */}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <input
        id={inputId}
        name={name}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...props}
      />
      {error ? (
        <p id={errorId} className={form.error}>
          <WarningIcon size={16} />
          <span>{error}</span>
        </p>
      ) : help ? (
        <p id={helpId} className={form.help}>
          {help}
        </p>
      ) : null}
    </div>
  );
}
