"use client";

import { useEffect } from "react";

/**
 * Bölüm akışla sonradan geldiği için tarayıcının #adres kaydırması boşa düşer; bölüm çizilince
 * adres bu id'yi gösteriyorsa ona kaydırır (T-168).
 */
export function ScrollToHash({ id }: { id: string }) {
  useEffect(() => {
    if (window.location.hash === `#${id}`) document.getElementById(id)?.scrollIntoView();
  }, [id]);
  return null;
}
