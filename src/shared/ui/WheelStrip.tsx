"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Bu kadar dikey tekerlek birikince raf bir kart kayar (fare çentiği ~100, dokunmatik yüzey azar azar). */
const STEP_DELTA = 50;
/** Hedefin ötesinde birikmeyi önler: bu kadar sessizlikten sonra kayma bitti sayılır. */
const SETTLE_MS = 500;

/**
 * Yatay kayan raf listesi (DESIGN.md · Raf): fare tekerleği rafı birer kart sağa sola kaydırır.
 * Rafın ucuna gelince tekerlek sayfayı kaydırmaya devam eder. Yatay kaydırma ve dokunmatik
 * tarayıcının kendi kaydırmasıdır.
 */
export function WheelStrip({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let target: number | null = null;
    let pending = 0;
    let last = 0;
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) >= Math.abs(event.deltaY) || event.ctrlKey) return;
      if (event.timeStamp - last > SETTLE_MS) target = null;
      last = event.timeStamp;
      const max = el.scrollWidth - el.clientWidth;
      const from = target ?? el.scrollLeft;
      if ((event.deltaY < 0 && from <= 1) || (event.deltaY > 0 && from >= max - 1)) return;
      event.preventDefault();
      pending += event.deltaY;
      if (Math.abs(pending) < STEP_DELTA) return;
      const first = el.firstElementChild as HTMLElement | null;
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      const step = (first?.offsetWidth ?? el.clientWidth / 4) + gap;
      target = Math.min(Math.max(from + Math.sign(pending) * step, 0), max);
      pending = 0;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollTo({ left: target, behavior: reduce ? "auto" : "smooth" });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <ul ref={ref} className={className}>
      {children}
    </ul>
  );
}
