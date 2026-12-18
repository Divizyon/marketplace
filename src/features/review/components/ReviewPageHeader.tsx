import type { ReactNode } from "react";
import styles from "./ReviewPageHeader.module.css";

/** Yönetim sayfası başı (DESIGN.md · Yönetim ekranları): h1, kısa açıklama, sağda eylemler. */
export function ReviewPageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className={styles.header}>
      <div className={styles.text}>
        <h1 className={styles.title}>{title}</h1>
        {description ? <p className={styles.description}>{description}</p> : null}
      </div>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </header>
  );
}
