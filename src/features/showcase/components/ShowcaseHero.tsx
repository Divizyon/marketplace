"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FocusEvent } from "react";
import { PosterArt, type PosterProduct } from "./PosterStrip";
import styles from "./ShowcaseHero.module.css";

/** Ara vermeden gelen tekerlek olayları tek hareket sayılır (fırlatılan dokunmatik yüzey dahil). */
const GESTURE_GAP_MS = 180;
/** Kendiliğinden geçişte afişler arası bekleme. */
export const HERO_AUTOPLAY_MS = 5000;

/**
 * Vitrin karuseli (DESIGN.md · Vitrin karuseli): Editörün seçtikleri ya da en yeni ürünler tam
 * genişlik afişlerde; `label` bölümün adı, `flag` her afişteki amber etiket. Fare
 * tekerleği afişler arasında birer birer geçer; ilk ya da son afişte tekerlek sayfayı kaydırır.
 * Dokunmatikte kaydırarak, noktalarla doğrudan geçilir; noktalar kaçıncı üründe olunduğunu gösterir.
 * Görünen afişin noktası büyüyüp amber olur; kayma yarıyı geçince komşuya geçer. Seçili afiş
 * (etkileşime açık olan) yalnız kayma bitince değişir. Birden çok afiş varsa 5 saniyede bir
 * kendiliğinden sonrakine kayar (sondan başa döner); fare üstündeyken ya da klavye odağı
 * içindeyken durur, her elle geçişte sayaç baştan başlar.
 */
export function ShowcaseHero({
  products,
  label = "Yeni çıkanlar",
  flag = "Yeni çıkan",
}: {
  products: readonly PosterProduct[];
  label?: string;
  flag?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  /** Noktalarda büyüyen: kaymada en çok görünen afiş. */
  const [shown, setShown] = useState(0);
  /** Gidilen afiş; kayma sürerken ara afişler seçili sayılmaz. */
  const current = useRef(0);
  /** Tekerlek ya da noktayla başlatılan kayma sürüyor. */
  const moving = useRef(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  const settle = (settled: number) => {
    moving.current = false;
    current.current = settled;
    setIndex(settled);
    setShown(settled);
  };

  const go = (next: number) => {
    const el = track.current;
    if (!el || Math.abs(el.scrollLeft - next * el.clientWidth) < 1) return;
    const reduce = window.matchMedia("not all").matches;
    el.scrollTo({ left: next * el.clientWidth, behavior: reduce ? "auto" : "smooth" });
    if (reduce) {
      settle(next);
      return;
    }
    current.current = next;
    moving.current = true;
    setShown(next);
  };

  const goRef = useRef(go);
  useEffect(() => {
    goRef.current = go;
  });

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let last = 0;
    const onWheel = (event: WheelEvent) => {
      // Yatay kaydırmayı tarayıcının kendi kaydırması (snap) yapar.
      if (Math.abs(event.deltaX) >= Math.abs(event.deltaY) || event.ctrlKey) return;
      const next = current.current + Math.sign(event.deltaY);
      if (next < 0 || next >= products.length) return;
      event.preventDefault();
      const fresh = event.timeStamp - last > GESTURE_GAP_MS;
      last = event.timeStamp;
      if (fresh) goRef.current(next);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [products.length]);

  const paused = hovered || focused;
  const count = products.length;
  // Aralıklı: karusel gizliyken (site intro'su `display:none`) `go` kaymadan döner; tek seferlik
  // zamanlayıcı orada ölür, aralık bir sonraki turda yeniden dener.
  useEffect(() => {
    if (paused || count < 2) return;
    const timer = window.setInterval(
      () => goRef.current((current.current + 1) % count),
      HERO_AUTOPLAY_MS,
    );
    return () => window.clearInterval(timer);
  }, [paused, count, shown]);

  const onBlur = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
  };

  const onScroll = () => {
    const el = track.current;
    if (!el || el.clientWidth === 0) return;
    const position = el.scrollLeft / el.clientWidth;
    const settled = Math.round(position);
    // Noktayla ya da tekerlekle gidilirken ara afişler büyümesin; elle kaydırmada en yakın büyür.
    if (!moving.current) setShown(settled);
    // scrollend olmayan tarayıcı (Safari) için: afişe oturunca seçili sayılır.
    if (Math.abs(position - settled) < 0.01 && (!moving.current || settled === current.current)) {
      settle(settled);
    }
  };

  // Kayma bitince (dokunmatik, snap, tekerlek, nokta) seçili afiş durduğu yerdir.
  const onScrollEnd = () => {
    const el = track.current;
    if (!el || el.clientWidth === 0) return;
    settle(Math.round(el.scrollLeft / el.clientWidth));
  };

  return (
    <section
      className={styles.hero}
      aria-roledescription="karusel"
      aria-label={label}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={onBlur}
    >
      <div ref={track} className={styles.track} onScroll={onScroll} onScrollEnd={onScrollEnd}>
        {products.map((product, i) => (
          <Link
            key={product.id}
            href={`/showcase/${product.slug}`}
            prefetch={false}
            className={styles.slide}
            aria-roledescription="afiş"
            aria-label={`${i + 1} / ${products.length}: ${product.name}`}
            inert={i !== index}
          >
            <PosterArt product={product} className={styles.art} />
            <span className={styles.shade} aria-hidden />
            <span className={styles.text}>
              <span className={styles.flag}>{flag}</span>
              <span className={styles.title}>{product.name}</span>
              {product.summary ? <span className={styles.summary}>{product.summary}</span> : null}
              <span className={styles.action}>İncele</span>
            </span>
          </Link>
        ))}
      </div>
      {products.length > 1 ? (
        <div className={styles.dots}>
          {products.map((product, i) => (
            <button
              key={product.id}
              type="button"
              className={styles.dot}
              aria-label={`${i + 1}. ürüne git: ${product.name}`}
              aria-current={i === index ? "true" : undefined}
              data-shown={i === shown || undefined}
              onClick={() => go(i)}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}
