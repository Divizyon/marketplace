"use client";

import { useEffect } from "react";
import { MIN_DELTA, nextHidden } from "./hide-on-scroll";

/**
 * Mobil üst çubuğu (marka + arama) aşağı kaydırınca gizler, yukarı kaydırınca geri getirir:
 * `<html data-topbar-hidden>`. Görünüm `AppSidebar.module.css`'te, yalnız mobil kırılmada;
 * masaüstü kenar çubuğu etkilenmez. Hiçbir şey çizmez.
 */
export function HideOnScroll() {
  useEffect(() => {
    const root = document.documentElement;
    let prevY = window.scrollY;
    let hidden = false;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const next = nextHidden(prevY, y, hidden);
      // Küçük adımlar birikir; yön ancak eşik aşılınca okunur.
      if (next !== hidden || Math.abs(y - prevY) > MIN_DELTA) prevY = y;
      if (next === hidden) return;
      hidden = next;
      root.toggleAttribute("data-topbar-hidden", hidden);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
      root.removeAttribute("data-topbar-hidden");
    };
  }, []);
  return null;
}
