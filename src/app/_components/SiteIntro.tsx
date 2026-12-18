"use client";

import { useEffect, useRef, useState } from "react";
import { playIntro, resolveDark } from "./site-intro";
import styles from "./SiteIntro.module.css";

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
    return playIntro(svg, resolveDark(), () => setDone(true));
  }, []);

  if (done) return null;
  return (
    <>
      {/* Sayfa yüklemesindeki view transition (slide-up) içerik gruplarını sahnenin üstüne çıkarmasın. */}
      <style>{"::view-transition-group(site-intro){z-index:1}"}</style>
      <svg
        ref={ref}
        className={styles.stage}
        style={{ viewTransitionName: "site-intro" }}
        viewBox="0 0 1200 500"
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      />
    </>
  );
}
