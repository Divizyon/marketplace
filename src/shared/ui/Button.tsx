import type { ComponentProps } from "react";
import styles from "./Button.module.css";

export type ButtonVariant = "primary" | "secondary" | "text" | "icon" | "get";

type Options = {
  variant?: ButtonVariant;
  /** Mobil üst menüdeki küçük boy (DESIGN.md · Buton). */
  compact?: boolean;
  /** Tam genişlik; metin satır kırabilir. */
  full?: boolean;
  className?: string;
};

/**
 * Buton sınıflarını üretir. `<Link>` ya da `<a>` buton görünümünde olacaksa bunu kullan; böylece
 * bağlantı gerçek bir `<a>` olarak kalır (DESIGN.md · Erişilebilirlik).
 */
export function buttonClass({ variant = "primary", compact, full, className }: Options = {}) {
  return [styles.button, styles[variant], compact && styles.compact, full && styles.full, className]
    .filter(Boolean)
    .join(" ");
}

type Props = ComponentProps<"button"> & Omit<Options, "className">;

/** Bir görünümde tek ana buton olur (DESIGN.md · Buton). */
export function Button({ variant, compact, full, className, type = "button", ...props }: Props) {
  return (
    <button type={type} className={buttonClass({ variant, compact, full, className })} {...props} />
  );
}
