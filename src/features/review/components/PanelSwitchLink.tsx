"use client";

import { LayoutDashboard, Store } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState, type MouseEvent } from "react";
import { buttonClass } from "@/shared/ui/Button";
import styles from "./PanelSwitchLink.module.css";

type Target = "showcase" | "review";

/** Dolgunun yayılma süresi; CSS'teki `--duration-base` ile aynı. */
const FILL_MS = 240;

const TARGETS = {
  showcase: { href: "/", label: "Marketplace'i keşfet", Icon: Store },
  review: { href: "/review", label: "İnceleme paneline dön", Icon: LayoutDashboard },
} as const;

/**
 * Kenar çubuğunun tepesindeki geçiş düğmesi: panelde vitrine, vitrinde panele götürür. Yalnız Program
 * Ekibi'ne çizilir (`SidebarMenu`). Basınca amber dolgu basılan noktadan yayılır ve sayfa gelene
 * kadar kalır (sayfa hemen gelse de yayılma tamamlanır); sonra aynı noktaya çekilir, altından yeni
 * yazı çıkar.
 */
export function PanelSwitchLink({ to }: { to: Target }) {
  const pathname = usePathname();
  const fill_ref = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [pressed, set_pressed] = useState<{ at: string; to: Target } | null>(null);
  const [filled, set_filled] = useState(false);
  // İlk yüklemede yazı oynamaz; yalnız düğmeyle geçişten sonra.
  const [switched, set_switched] = useState(false);
  if (pressed && filled && pressed.at !== pathname) {
    set_pressed(null);
    set_switched(true);
  }

  const { href, label } = TARGETS[to];
  // Bağlantı hemen yeni hedefe geçer; görünen yazı dolgu çekilene kadar bekler.
  const shown = pressed?.to ?? to;
  const { label: shown_label, Icon } = TARGETS[shown];

  function press(event: MouseEvent<HTMLAnchorElement>) {
    // Yeni sekmede açılınca bu sayfa değişmez.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const fill = fill_ref.current;
    if (fill) {
      const box = event.currentTarget.getBoundingClientRect();
      const by_pointer = event.detail > 0;
      // Merkez geçişsiz taşınır; yoksa dolgu eski noktadan kayarak açılır.
      fill.style.transition = "none";
      fill.style.setProperty("--x", by_pointer ? `${event.clientX - box.left}px` : "50%");
      fill.style.setProperty("--y", by_pointer ? `${event.clientY - box.top}px` : "50%");
      void fill.offsetWidth;
      fill.style.transition = "";
    }
    set_pressed({ at: pathname, to });
    set_filled(false);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => set_filled(true), FILL_MS);
  }

  const content = (
    <span key={shown} className={styles.content} data-switched={switched || undefined}>
      <Icon className={styles.icon} size={18} strokeWidth={2} aria-hidden />
      <span className={styles.label}>{shown_label}</span>
    </span>
  );

  return (
    <Link
      href={href}
      className={buttonClass({ variant: "secondary", full: true, className: styles.switch })}
      aria-label={label}
      title={label}
      onClick={press}
    >
      {content}
      <span
        ref={fill_ref}
        className={styles.fill}
        data-on={pressed !== null || undefined}
        aria-hidden
      >
        {content}
      </span>
    </Link>
  );
}
