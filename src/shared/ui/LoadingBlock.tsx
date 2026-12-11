import styles from "./loading.module.css";

/** Yükleniyor durumu: gelecek içeriğin yerinde iskelet bloklar (DESIGN.md · Boş durum, yükleniyor, hata). */
export function LoadingBlock({ label = "Yükleniyor…" }: { label?: string }) {
  return (
    <div className={styles.block} role="status" aria-busy="true">
      <span className="visually_hidden">{label}</span>
      <div className={styles.bar} aria-hidden="true" />
      <div className={styles.bar} aria-hidden="true" />
      <div className={styles.bar_short} aria-hidden="true" />
    </div>
  );
}
