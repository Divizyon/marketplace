"use client";

import { useEffect, useState } from "react";
import styles from "./Konami.module.css";

const CODE = [
  "ArrowUp",
  "ArrowUp",
  "ArrowDown",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowLeft",
  "ArrowRight",
  "b",
  "a",
];
const MESSAGE = "tinsinhan made this masterpiece";

/** Tuş dizisiyle açılan kısa mesaj katmanı; birkaç saniye sonra kendiliğinden kapanır. */
export function Konami() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let progress = 0;
    const onKey = (e: KeyboardEvent) => {
      // Tarayıcı otomatik doldururken `key`siz keydown gönderebilir.
      if (!e.key) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      progress = key === CODE[progress] ? progress + 1 : key === CODE[0] ? 1 : 0;
      if (progress === CODE.length) {
        progress = 0;
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => setOpen(false), 5200);
    return () => window.clearTimeout(timer);
  }, [open]);

  if (!open) return null;
  return (
    <div className={styles.veil} role="status" onClick={() => setOpen(false)}>
      <span className="visually_hidden">{MESSAGE}</span>
      <p className={styles.text} aria-hidden>
        {[...MESSAGE].map((char, i) => (
          <span key={i} className={styles.char} style={{ "--i": i } as React.CSSProperties}>
            {char === " " ? "\u00a0" : char}
          </span>
        ))}
      </p>
    </div>
  );
}
