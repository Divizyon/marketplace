import { ArrowDown, ArrowUp } from "lucide-react";
import type { RankChange } from "../catalog";
import styles from "./TopChart.module.css";

/** Ekran okuyucu metni; değişim yoksa boş. */
export function rankChangeLabel(change: RankChange | undefined): string {
  if (!change) return "";
  if (change === "new") return ", listeye yeni girdi";
  return `, bir haftada ${Math.abs(change)} sıra ${change > 0 ? "yükseldi" : "düştü"}`;
}

/** Bir haftalık sıra değişimi (DESIGN.md · Top listeler). Bağlantının etiketi metni ayrıca söyler. */
export function RankChangeMark({ change }: { change: RankChange | undefined }) {
  if (!change) return null;
  if (change === "new") {
    return (
      <span className={styles.change} data-direction="new" aria-hidden>
        Yeni
      </span>
    );
  }
  const Arrow = change > 0 ? ArrowUp : ArrowDown;
  return (
    <span className={styles.change} data-direction={change > 0 ? "up" : "down"} aria-hidden>
      <Arrow size={12} strokeWidth={2.8} />
      {Math.abs(change)}
    </span>
  );
}
