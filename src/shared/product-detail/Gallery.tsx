"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./Gallery.module.css";

export type GalleryImage = { id: string; url: string };

/**
 * Büyütülebilir galeri (AC-3.1.1-02). Paket kullanılmaz: tarayıcının <dialog> öğesi kullanılır;
 * Esc ile kapanır, odak açılınca pencereye, kapanınca tıklanan görsele döner.
 * Büyük görsel yalnızca pencere açıkken çizilir: kapalıyken sayfada tek kopya görsel vardır.
 */
export function Gallery({ images, productName }: { images: GalleryImage[]; productName: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (openIndex !== null && !dialog.open) dialog.showModal();
    if (openIndex === null && dialog.open) dialog.close();
  }, [openIndex]);

  const alt = (index: number) => `${productName} görseli ${index + 1}`;
  const current = openIndex === null ? null : images[openIndex];
  const last = images.length - 1;
  const dragStart = useRef<number | null>(null);
  const [dir, setDir] = useState<1 | -1>(1);
  const go = (step: 1 | -1) => {
    setDir(step);
    setOpenIndex((i) => (i === null ? i : Math.min(last, Math.max(0, i + step))));
  };

  return (
    <>
      <ul className={styles.grid}>
        {images.map((image, index) => (
          <li key={image.id}>
            <button
              type="button"
              onClick={() => setOpenIndex(index)}
              aria-label={`${alt(index)}, büyüt`}
              className={styles.thumb}
            >
              {/* İmzalı URL kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.url} alt={alt(index)} loading="lazy" className={styles.image} />
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        aria-label={current ? alt(openIndex!) : "Görsel"}
        onClose={() => setOpenIndex(null)}
        onClick={(e) => {
          // Pencerenin içi tamamen doludur: hedef <dialog> ise tıklama karartıya olmuştur.
          if (e.target === e.currentTarget) setOpenIndex(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") go(-1);
          if (e.key === "ArrowRight") go(1);
        }}
        className={styles.dialog}
      >
        {current ? (
          <div className={styles.viewer}>
            <div
              className={styles.stage}
              onPointerDown={(e) => {
                dragStart.current = e.clientX;
              }}
              onPointerUp={(e) => {
                if (dragStart.current === null) return;
                const dx = e.clientX - dragStart.current;
                dragStart.current = null;
                if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
              }}
              onPointerCancel={() => {
                dragStart.current = null;
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={openIndex}
                src={current.url}
                alt={alt(openIndex!)}
                draggable={false}
                className={`${styles.full} ${dir === 1 ? styles.fromRight : styles.fromLeft}`}
              />
              <button
                type="button"
                className={`${styles.arrow} ${styles.arrowPrev}`}
                onClick={() => go(-1)}
                disabled={openIndex === 0}
                aria-label="Önceki"
              >
                ‹
              </button>
              <button
                type="button"
                className={`${styles.arrow} ${styles.arrowNext}`}
                onClick={() => go(1)}
                disabled={openIndex === last}
                aria-label="Sonraki"
              >
                ›
              </button>
            </div>
            <div className={styles.controls}>
              <span className={styles.counter} aria-live="polite">
                {openIndex! + 1} / {images.length}
              </span>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
