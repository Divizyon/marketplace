"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { buttonClass } from "@/shared/ui/Button";
import styles from "./ProductPages.module.css";

/** Bir sayfadaki en çok ürün; ekrana göre 3 × 2, 2 × 3 ya da 1 × 6 dizilir (ProductPages.module.css). */
export const PAGE_SIZE = 6;
/** Fare bu kadar piksel oynamadan tıklama sayılır, sürükleme başlamaz. */
const DRAG_THRESHOLD = 5;
/** Bırakınca sayfa değişmesi için: genişliğin bu oranı kadar çekiş ya da hızlı bir savurma (px/ms). */
const DRAG_RATIO = 0.15;
const FLICK_SPEED = 0.3;

type Props = {
  /** Grubun adı; düğmelerin ekran okuyucu adında geçer. */
  title: string;
  head: ReactNode;
  count: number;
  /** `<li>` satırları; yerleri `--c3/--r3` gibi değişkenlerle gelir (CategoryRows). */
  children: ReactNode;
};

/** Bir sayfa ilerlemenin piksel karşılığı: görünen içerik genişliği + sütun arası. */
function measure(el: HTMLElement) {
  const css = getComputedStyle(el);
  const px = (value: string) => parseFloat(value) || 0;
  return el.clientWidth - px(css.paddingLeft) - px(css.paddingRight) + px(css.columnGap);
}

function slide(el: HTMLElement, left: number) {
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  el.scrollTo({ left, behavior: reduced ? "auto" : "smooth" });
}

/**
 * Yatay sayfalı ürün grubu (DESIGN.md · Ürün sayfaları): sayfada en çok 6 ürün, kalanlar sağda
 * sayfa sayfa durur. Dokunmatikte ve yatay tekerlekte tarayıcının kendi snap'li kaydırmasıdır,
 * fareyle oklar kullanılır ya da liste tutulup çekilir; dikey tekerlek sayfayı kaydırmaya devam eder. Tek sayfada oklar çizilmez.
 */
export function ProductPages({ title, head, count, children }: Props) {
  const list = useRef<HTMLUListElement>(null);
  // Okla gidilen sayfa: kayma sürerken aradaki konumlar sayıyı geri almaz, art arda tıklama birikir.
  const target = useRef<number | null>(null);
  const pages = Math.ceil(count / PAGE_SIZE);
  const [page, set_page] = useState(0);

  useEffect(() => {
    const el = list.current;
    if (!el) return;
    // Bırakılan sürüklemede kayma bitene kadar yapışma kapalıdır; burada geri açılır.
    const release = () => {
      target.current = null;
      el.style.scrollSnapType = "";
    };
    const update = () => {
      const step = measure(el);
      if (step <= 0) return;
      if (target.current !== null) {
        if (Math.abs(el.scrollLeft - target.current * step) > 2) return;
        release();
      }
      set_page(Math.min(Math.round(el.scrollLeft / step), pages - 1));
    };
    const resize = () => {
      release();
      update();
    };

    let drag: { x: number; left: number; page: number; time: number; moved: boolean } | null = null;
    const down = (event: PointerEvent) => {
      release();
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      if (el.scrollWidth <= el.clientWidth) return;
      const step = measure(el);
      drag = {
        x: event.clientX,
        left: el.scrollLeft,
        page: Math.round(el.scrollLeft / step),
        time: event.timeStamp,
        moved: false,
      };
    };
    const move = (event: PointerEvent) => {
      if (!drag) return;
      // Düğme liste dışında bırakıldıysa pointerup buraya gelmez.
      if (!(event.buttons & 1)) {
        drag = null;
        return;
      }
      const dx = event.clientX - drag.x;
      if (!drag.moved) {
        if (Math.abs(dx) < DRAG_THRESHOLD) return;
        drag.moved = true;
        el.setPointerCapture(event.pointerId);
        el.style.scrollSnapType = "none";
        el.style.cursor = "grabbing";
      }
      el.scrollLeft = drag.left - dx;
    };
    const up = (event: PointerEvent) => {
      if (!drag) return;
      const { x, page: from, time, moved } = drag;
      drag = null;
      if (!moved) return;
      el.style.cursor = "";
      // Sürüklemenin sonundaki tıklama ürünü açmasın.
      const block = (click: Event) => click.preventDefault();
      el.addEventListener("click", block, { capture: true, once: true });
      window.setTimeout(() => el.removeEventListener("click", block, { capture: true }), 0);

      const dx = event.clientX - x;
      const step = measure(el);
      const speed = Math.abs(dx) / Math.max(event.timeStamp - time, 1);
      const turned = Math.abs(dx) > step * DRAG_RATIO || speed > FLICK_SPEED;
      const next = Math.min(Math.max(from - (turned ? Math.sign(dx) : 0), 0), pages - 1);
      target.current = next;
      slide(el, next * step);
      // Zaten yerindeyse kaydırma olayı gelmez.
      if (Math.abs(el.scrollLeft - next * step) <= 2) update();
    };
    // Bağlantı ve görselin yerel sürüklemesi kaydırmayı bozar.
    const no_native_drag = (event: Event) => event.preventDefault();

    el.addEventListener("scroll", update, { passive: true });
    el.addEventListener("wheel", release, { passive: true });
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("dragstart", no_native_drag);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    observer?.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      el.removeEventListener("wheel", release);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("dragstart", no_native_drag);
      observer?.disconnect();
    };
  }, [pages]);

  const go = (next: number) => {
    const el = list.current;
    if (!el) return;
    target.current = next;
    set_page(next);
    slide(el, next * measure(el));
  };

  return (
    <>
      {head}
      <ul ref={list} className={styles.pages}>
        {children}
        <li className={styles.end} aria-hidden="true" style={end_place(count)} />
      </ul>
      {pages > 1 ? (
        <div role="group" aria-label={`${title} sayfaları`} className={styles.controls}>
          <button
            type="button"
            className={buttonClass({ variant: "icon" })}
            aria-label="Önceki sayfa"
            disabled={page === 0}
            onClick={() => go(page - 1)}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <span className={styles.count} aria-live="polite">
            <span className="visually_hidden">Sayfa </span>
            {page + 1} / {pages}
          </span>
          <button
            type="button"
            className={buttonClass({ variant: "icon" })}
            aria-label="Sonraki sayfa"
            disabled={page >= pages - 1}
            onClick={() => go(page + 1)}
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </>
  );
}

/** Son sayfa eksikse de tam genişlikte kalsın: boş öğe son sayfanın son sütununda durur. */
function end_place(count: number) {
  const end = (cols: number) => Math.ceil(count / PAGE_SIZE) * cols;
  return { "--c3": end(3), "--c2": end(2), "--c1": end(1) } as CSSProperties;
}
