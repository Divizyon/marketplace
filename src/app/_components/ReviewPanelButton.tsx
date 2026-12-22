"use client";

import { LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isReviewPath } from "@/features/review/components/review_links";
import { buttonClass } from "@/shared/ui/Button";
import styles from "./ReviewPanelButton.module.css";

/**
 * Üst çubukta "Ürün ekle"nin solundaki "İnceleme paneli" bağlantısı. Yalnız Program Ekibi'ne
 * çizilir; görünürlük kararı sunucudadır (`AddProductLink` · `canViewProgramPanel`, hesap
 * menüsündekiyle aynı). /review altında çizilmez (kenar çubuğu zaten panel menüsüdür); dar masaüstünde yalnız ikon.
 */
export function ReviewPanelButton() {
  if (isReviewPath(usePathname())) return null;

  return (
    <Link
      href="/review"
      aria-label="İnceleme paneli"
      className={buttonClass({ variant: "secondary", className: styles.link })}
    >
      <LayoutDashboard size={18} strokeWidth={2} aria-hidden />
      <span className={styles.label}>İnceleme paneli</span>
    </Link>
  );
}
