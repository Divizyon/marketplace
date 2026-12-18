import { CURATOR_NOTE_LABEL } from "../types";
import styles from "./CollectionCuratorNote.module.css";

/**
 * Ürünün bu koleksiyondaki notu (AC-8.1.3-02), düz metin. Saf bileşendir: yönetim listesinde ve
 * ziyaretçi sayfasında (T-129) ürün kartının altında aynı görünür.
 */
export function CollectionCuratorNote({ note }: { note: string }) {
  return (
    <p className={styles.note}>
      <span className={styles.label}>{CURATOR_NOTE_LABEL}</span>
      <span className={styles.text}>{note}</span>
    </p>
  );
}
