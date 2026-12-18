import { ViewTransition } from "react";
import { initialOf, toneOf } from "@/shared/ui/CategoryGlyph";
import tone from "@/shared/ui/tone.module.css";
import { CoverImage } from "./CoverImage";
import styles from "./AppIcon.module.css";

/**
 * Ürün ikonu (DESIGN.md · İkon): yuvarlatılmış kare. Kapak varsa kapaktan kırpılır; yoksa ürünün
 * baş harfi ürüne özgü tonda çizilir. `coverUrl === null` "kapak yok ya da okunamadı" demektir ve
 * yer tutucu `data-testid="cover-placeholder"` taşır. `transitionName` verilirse ikon sayfa
 * geçişinde aynı adlı ikona dönüşür (liste → ürün sayfası).
 */
export function AppIcon({
  name,
  coverUrl,
  size = "md",
  transitionName,
  className,
}: {
  name: string;
  coverUrl?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
  transitionName?: string;
  className?: string;
}) {
  const initial = initialOf(name);
  const classes = [styles.icon, styles[size], className].filter(Boolean).join(" ");
  const placeholder = (
    <span
      aria-hidden="true"
      data-testid={coverUrl === null ? "cover-placeholder" : undefined}
      data-tone={toneOf(name)}
      className={`${classes} ${tone.tone} ${styles.letter}`}
      data-card-media=""
    >
      {initial}
    </span>
  );
  const icon = coverUrl ? (
    <CoverImage src={coverUrl} className={classes} fallback={placeholder} />
  ) : (
    placeholder
  );
  if (!transitionName) return icon;
  return (
    <ViewTransition name={transitionName} share="icon-morph" default="none">
      {icon}
    </ViewTransition>
  );
}
