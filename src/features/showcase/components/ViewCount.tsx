import { Eye } from "lucide-react";
import styles from "./ViewCount.module.css";

const COMPACT = new Intl.NumberFormat("tr-TR", { notation: "compact", maximumFractionDigits: 1 });
const FULL = new Intl.NumberFormat("tr-TR");

/** Görünen kısa sayı: 950 → "950", 1200 → "1,2 B". */
export function formatViewCount(count: number): string {
  return COMPACT.format(count);
}

/**
 * Göz ikonu ve son 30 günün görüntülenme sayısı (T-140). Ekran okuyucu tam cümleyi okur.
 * Vitrin önerisidir; ödül ya da puan değildir.
 */
export function ViewCount({ count, className }: { count: number; className?: string }) {
  return (
    <span className={className ? `${styles.count} ${className}` : styles.count}>
      <Eye size={14} strokeWidth={2.25} aria-hidden />
      <span aria-hidden>{formatViewCount(count)}</span>
      <span className="visually_hidden">Son 30 günde {FULL.format(count)} kez görüntülendi</span>
    </span>
  );
}
