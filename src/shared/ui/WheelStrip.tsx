"use client";

import {
  Children,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import styles from "./WheelStrip.module.css";

/** Bu kadar dikey tekerlek birikince raf bir kart kayar (fare çentiği ~100, dokunmatik yüzey azar azar). */
const STEP_DELTA = 50;
/** Hedefin ötesinde birikmeyi önler: bu kadar sessizlikten sonra kayma bitti sayılır. */
const SETTLE_MS = 500;
/** Fare bu kadar piksel oynamadan tıklama sayılır, sürükleme başlamaz. */
const DRAG_THRESHOLD = 5;
/**
 * Rafın sonuna bu kadar piksel kala "sondayız" sayılır. `scrollLeft` kesirli, `clientWidth` ve
 * `scrollWidth` tam sayıya yuvarlanır (dar ekranda 1921/1922 gibi); 1 px'lik eşik son kartı soluk bırakıyordu.
 */
const END_TOLERANCE = 3;

/**
 * Yatay kayan raf listesi (DESIGN.md · Raf): fare tekerleği rafı birer kart sağa sola kaydırır, fareyle tutup çekmek de kaydırır.
 * Rafın ucuna gelince tekerlek sayfayı kaydırmaya devam eder. Yatay kaydırma ve dokunmatik
 * tarayıcının kendi kaydırmasıdır.
 *
 * Rafın sağında kart varken sağ kenar soluklaşır (T-159, raf devam ettiğini gösterir); sona gelince ya da
 * taşma yoksa soluklaşma kalkar. Durum `data-end` olarak yazılır; kartlar soluk halde de tıklanabilir.
 */
export function WheelStrip({ ref: outer, children, className, ...props }: ComponentProps<"ul">) {
  const ref = useRef<HTMLUListElement>(null);
  useImperativeHandle(outer, () => ref.current as HTMLUListElement);
  // Taşma yokken (ve sunucuda) soluklaşma yoktur.
  const [atEnd, setAtEnd] = useState(true);
  const count = Children.count(children);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () =>
      setAtEnd(el.scrollWidth - (el.scrollLeft + el.clientWidth) <= END_TOLERANCE);
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(el);
    // Kart boyutu değişince (kapak/yazı tipi yüklenince) kutu değişmez ama kaydırılabilir genişlik değişir.
    for (const child of el.children) observer?.observe(child);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, [count]);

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
      const reduce = window.matchMedia("not all").matches;
      el.scrollTo({ left: target, behavior: reduce ? "auto" : "smooth" });
    };
    el.addEventListener("wheel", onWheel, { passive: false });

    // Fareyle tutup sürükleme: kayarken yapışma (snap) kapanır, bırakınca en yakın karta oturur.
    let drag: { x: number; left: number; moved: boolean } | null = null;
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      drag = { x: event.clientX, left: el.scrollLeft, moved: false };
    };
    const onMove = (event: PointerEvent) => {
      if (!drag) return;
      const dx = event.clientX - drag.x;
      if (!drag.moved) {
        if (Math.abs(dx) < DRAG_THRESHOLD) return;
        drag.moved = true;
        el.setPointerCapture(event.pointerId);
        el.style.scrollSnapType = "none";
        el.style.userSelect = "none";
        el.style.cursor = "grabbing";
      }
      el.scrollLeft = drag.left - dx;
    };
    const onEnd = () => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      if (!moved) return;
      el.style.scrollSnapType = "";
      el.style.userSelect = "";
      el.style.cursor = "";
      // Sürüklemenin sonundaki tıklama kartı açmasın.
      const block = (event: Event) => event.preventDefault();
      el.addEventListener("click", block, { capture: true, once: true });
      window.setTimeout(() => el.removeEventListener("click", block, { capture: true }), 0);
    };
    // Bağlantı ve görselin yerel sürüklemesi kaydırmayı bozar.
    const noNativeDrag = (event: Event) => event.preventDefault();
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onEnd);
    el.addEventListener("pointercancel", onEnd);
    el.addEventListener("dragstart", noNativeDrag);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onEnd);
      el.removeEventListener("pointercancel", onEnd);
      el.removeEventListener("dragstart", noNativeDrag);
    };
  }, []);

  return (
    <ul
      ref={ref}
      {...props}
      className={className ? `${className} ${styles.fade}` : styles.fade}
      data-end={atEnd}
    >
      {children}
    </ul>
  );
}
