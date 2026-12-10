import type { HTMLAttributes, ReactNode } from "react";
import { InfoIcon, SuccessIcon, WarningIcon } from "./icons";
import styles from "./Notice.module.css";

export type NoticeTone = "info" | "success" | "error";

type Props = Omit<HTMLAttributes<HTMLDivElement>, "title"> & {
  tone?: NoticeTone;
  title?: ReactNode;
  children?: ReactNode;
};

const ICONS = { info: InfoIcon, success: SuccessIcon, error: WarningIcon };

/**
 * Uyarı ve bildirim kutusu (DESIGN.md · Uyarı ve bildirim kutusu): solda ikon, sağda başlık ve
 * açıklama. Hata türü varsayılan olarak `role="alert"` taşır; çağıran `role` vererek değiştirebilir.
 */
export function Notice({ tone = "info", title, children, className, role, ...props }: Props) {
  const Icon = ICONS[tone];
  return (
    <div
      role={role ?? (tone === "error" ? "alert" : undefined)}
      className={[styles.notice, styles[tone], className].filter(Boolean).join(" ")}
      {...props}
    >
      <span className={styles.icon}>
        <Icon />
      </span>
      <div className={styles.body}>
        {title ? <div className={styles.title}>{title}</div> : null}
        {children ? <div className={styles.content}>{children}</div> : null}
      </div>
    </div>
  );
}
