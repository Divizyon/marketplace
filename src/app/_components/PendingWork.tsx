import styles from "./TabBar.module.css";
import { summarize_viewer_work, viewer_work } from "./work";

/**
 * Hesap sekmesindeki iş göstergeleri (T-198). Karşılama kartıyla aynı `cache`'li okumayı kullanır;
 * oturum okudukları için <Suspense> içinde durur. Kök layout sayfa geçişinde yeniden çizilmediği
 * için yenilenene kadar eski kalabilir; bunun için ayrıca istek atılmaz.
 */

/** Avatarın sağ üstündeki amber nokta: yalnız kişinin yapması gereken iş varsa. */
export async function PendingWorkDot() {
  const work = await viewer_work();
  if (!work || !summarize_viewer_work(work, false)?.pending) return null;
  return (
    <span className={styles.pending}>
      <span className="visually_hidden">Bekleyen işin var </span>
    </span>
  );
}

/** Satırın sağındaki etiket: "Ürünlerim"de (`team`) "1 düzeltme", "İnceleme paneli"nde sayı. */
export async function WorkTag({ kind }: { kind: "team" | "program" }) {
  const work = await viewer_work();
  if (work?.kind !== kind) return null;
  return summarize_viewer_work(work, false)?.tag ?? null;
}
