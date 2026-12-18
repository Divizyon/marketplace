"use client";

import { useEffect, useRef, useState } from "react";
import { playIntro, resolveDark } from "./site-intro";
import styles from "./SiteIntro.module.css";

/**
 * Boyamadan önce çalışır: intro oynarken site gövdesi `data-intro="hold"` ile çizilmez ve görselleri yüklenmez;
 * intro bekleme noktasına gelince açılır. JS hiç gelmezse emniyet 9 sn sonra siteyi açar.
 */
export const INTRO_HOLD_SCRIPT = `if(!matchMedia("(prefers-reduced-motion: reduce)").matches){var h=document.documentElement;h.dataset.intro="hold";setTimeout(function(){delete h.dataset.intro},9000)}`;

/**
 * Açılış animasyonu (DESIGN.md · Açılış animasyonu). Kök layout'ta durduğu için yalnız tam sayfa yüklemesinde
 * bir kez oynar (istemci gezintisinde layout yeniden kurulmaz); bitince DOM'dan kalkar.
 * Sahne sunucu HTML'inde boş gelir, CSS ilk boyamadan itibaren sayfayı örter.
 */
export function SiteIntro() {
  const ref = useRef<SVGSVGElement>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const svg = ref.current;
    // Azaltılmış harekette açılış hiç oynamaz (CSS de ilk boyamada gizler).
    if (!svg || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDone(true);
      return;
    }
    // Intro hemen başlar ve site yüklenmeye çalışıp animasyonu dondurmasın diye gövde gizli bekler
    // (`data-intro="hold"`). Intro bekleme noktasına (zoom öncesi) gelince `ready` ilk kez sorulur: site açılır,
    // sayfanın verisi (Supabase) akıp bitince, yazı tipleri yüklenip art arda 6 kare akıcı gelince intro sitenin içine
    // girer; veri takılırsa en geç 5 sn sonra yine de girer.
    const root = document.documentElement;
    let raf = 0;
    let revealed = false;
    let ok = false;
    let revealAt = 0;
    let last = 0;
    let smooth = 0;
    const probe = (now: number) => {
      smooth = last && now - last < 50 ? smooth + 1 : 0;
      last = now;
      const loaded = document.readyState === "complete" && document.fonts?.status !== "loading";
      if ((loaded && smooth >= 6) || now - revealAt > 5000) ok = true;
      else raf = requestAnimationFrame(probe);
    };
    const ready = () => {
      if (!revealed) {
        revealed = true;
        revealAt = performance.now();
        delete root.dataset.intro;
        raf = requestAnimationFrame(probe);
      }
      return ok;
    };
    // Geliştirmede Strict Mode efekti kurup temizleyip yeniden kurar; temizlik gövde kilidini kaldırdığı için yeniden kilitle.
    root.dataset.intro = "hold";
    const stop = playIntro(svg, resolveDark(), () => setDone(true), ready);
    return () => {
      cancelAnimationFrame(raf);
      delete root.dataset.intro;
      stop();
    };
  }, []);

  if (done) return null;
  return (
    <>
      {/* Sayfa yüklemesindeki view transition (slide-up) içerik gruplarını sahnenin üstüne çıkarmasın. */}
      <style>
        {`::view-transition-group(site-intro){z-index:1}html[data-intro="hold"] body>:not([data-intro-stage]):not(script):not(style){display:none}`}
      </style>
      <svg
        ref={ref}
        data-intro-stage=""
        className={styles.stage}
        style={{ viewTransitionName: "site-intro" }}
        viewBox="0 0 1200 500"
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      />
    </>
  );
}
