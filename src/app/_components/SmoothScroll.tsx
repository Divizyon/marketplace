"use client";

import { useEffect } from "react";

/** Kalan yolun ~%63'ü bu sürede alınır; büyüdükçe kayma uzar. */
const GLIDE_MS = 120;
/** Tarayıcının konumu yuvarlama payı. */
const ROUNDING = 2;
/** Konum bundan çok saparsa sayfayı başkası kaydırmıştır (gezinme gibi); animasyon bırakılır. */
const MAX_SHIFT = 50;
/** Satır birimli tekerlekte (Firefox) bir satırın piksel karşılığı. */
const LINE_PX = 33;

/** Dokunmatik yüzey zaten akıcıdır; yalnız çentikli fare (120'nin katı) yumuşatılır. */
function isMouseWheel(event: WheelEvent) {
  const { wheelDeltaY = 0 } = event as WheelEvent & { wheelDeltaY?: number };
  return wheelDeltaY !== 0 && wheelDeltaY % 120 === 0;
}

/** Pencere, açık sheet ya da kendi içinde kayan alan tarayıcıya bırakılır. */
function ownsScroll(target: EventTarget | null) {
  if (getComputedStyle(document.body).overflowY === "hidden") return true;
  let el = target instanceof Element ? target : null;
  for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    if (el.matches("dialog, [aria-modal='true']")) return true;
    if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) {
      return true;
    }
  }
  return false;
}

/** Fare tekerleğiyle sayfa kaydırmasını yumuşatır (DESIGN.md · Hareket). Hiçbir şey çizmez. */
export function SmoothScroll() {
  useEffect(() => {
    const root = document.documentElement;
    let frame = 0;
    let position = 0;
    let target = 0;
    let last = 0;

    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const step = (now: number) => {
      const shift = window.scrollY - position;
      if (Math.abs(shift) > MAX_SHIFT) return stop();
      // Üstteki içerik yüklenince tarayıcı konumu düzeltir (scroll anchoring); kayma yeni yerden sürer.
      if (Math.abs(shift) > ROUNDING) {
        position += shift;
        target += shift;
      }
      position += (target - position) * (1 - Math.exp(-Math.max(now - last, 0) / GLIDE_MS));
      last = now;
      const done = Math.abs(target - position) < 0.5;
      if (done) position = target;
      window.scrollTo({ top: position, behavior: "instant" });
      frame = done ? 0 : requestAnimationFrame(step);
    };
    const onWheel = (event: WheelEvent) => {
      // defaultPrevented: tekerleği raf ya da menü kullandı (WheelStrip).
      if (event.defaultPrevented || event.ctrlKey || event.shiftKey) return;
      if (!isMouseWheel(event) || ownsScroll(event.target)) return stop();
      event.preventDefault();
      if (!frame) {
        position = target = window.scrollY;
        last = performance.now();
        frame = requestAnimationFrame(step);
      }
      const unit = event.deltaMode === 1 ? LINE_PX : event.deltaMode === 2 ? root.clientHeight : 1;
      const max = root.scrollHeight - root.clientHeight;
      target = Math.min(Math.max(target + event.deltaY * unit, 0), max);
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", stop);
    window.addEventListener("pointerdown", stop);
    return () => {
      stop();
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", stop);
      window.removeEventListener("pointerdown", stop);
    };
  }, []);
  return null;
}
