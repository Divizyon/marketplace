"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import styles from "./ReadMore.module.css";

/**
 * Uzun açıklama kısaltılır; "Devamını oku" tamamını açar (App Store'daki "devamı"). İçerik
 * sığıyorsa düğme çizilmez. Betik yoksa metnin tamamı görünür (kısaltma yalnız istemcide).
 */
export function ReadMore({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"unknown" | "fits" | "clamped" | "open">("unknown");

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setState(el.scrollHeight > el.clientHeight + 4 ? "clamped" : "fits");
  }, []);

  return (
    <div className={styles.root}>
      <div ref={ref} className={styles.content} data-state={state}>
        {children}
      </div>
      {state === "clamped" ? (
        <button
          type="button"
          className={styles.more}
          aria-expanded={false}
          onClick={() => setState("open")}
        >
          Devamını oku
        </button>
      ) : null}
    </div>
  );
}
