"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Site içinde bir önceki sayfa varsa oraya döner. Navigation API yalnız aynı kaynaklı geçmişi
 * listeler; Next `Link` geçişlerinde `document.referrer` güncellenmediği için birincil ölçüt odur.
 * API'si olmayan tarayıcıda referrer'a düşer.
 */
export function has_in_site_previous(win: Window): boolean {
  const nav = (win as Window & { navigation?: { currentEntry?: { index: number } | null } })
    .navigation;
  if (nav?.currentEntry) return nav.currentEntry.index > 0;
  return win.history.length > 1 && win.document.referrer.startsWith(win.location.origin);
}

/** Siteden geldiyse bir önceki sayfaya (kaldığı yere), yoksa vitrine döner. */
export function BackLink({ className, children }: { className?: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <Link
      href="/"
      className={className}
      onClick={(event) => {
        if (has_in_site_previous(window)) {
          event.preventDefault();
          router.back();
        }
      }}
    >
      {children}
    </Link>
  );
}
