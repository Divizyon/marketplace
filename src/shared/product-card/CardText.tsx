"use client";

import type { ElementType, MouseEvent, ReactNode } from "react";

/**
 * Kartın ad ve özeti: seçilebilir olsun diye kartın bağlantısının üstündedir, bu yüzden düz
 * tıklamayı o bağlantıya kendisi iletir (Ctrl/Cmd/Shift tuşlarıyla birlikte, yeni sekme dahil).
 * Metin seçiliyorsa (sürükleme) iletmez. Kartta bağlantı yoksa (inceleme önizlemesi) bir şey
 * yapmaz. Klavye ve ekran okuyucu kartın bağlantısını kullanır, burası yalnızca fare içindir.
 */
export function CardText({
  as: Tag,
  children,
  ...props
}: {
  as: ElementType;
  children: ReactNode;
  className?: string;
  "data-card-name"?: string;
  "data-card-meta"?: string;
}) {
  function open(event: MouseEvent<HTMLElement>) {
    if (window.getSelection()?.toString()) return;
    const link = event.currentTarget.closest("[data-card]")?.querySelector(":scope > a");
    link?.dispatchEvent(
      new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
      }),
    );
  }
  return (
    <Tag {...props} onClick={open}>
      {children}
    </Tag>
  );
}
