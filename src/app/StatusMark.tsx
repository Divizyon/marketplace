import styles from "./status.module.css";

/** Rafta eğilmiş bir uygulama ikonu: iki soluk komşunun arasında, hafifçe süzülür. */
export function StatusMark({ glyph }: { glyph: string }) {
  return (
    <div className={styles.mark} aria-hidden="true">
      <span className={`${styles.tile} ${styles.tile_left}`} />
      <span className={`${styles.tile} ${styles.tile_main}`}>{glyph}</span>
      <span className={`${styles.tile} ${styles.tile_right}`} />
      <span className={styles.shadow} />
    </div>
  );
}
