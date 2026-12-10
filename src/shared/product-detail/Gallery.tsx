"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/shared/ui/Button";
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
        className={styles.dialog}
      >
        {current ? (
          <div className={styles.viewer}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={current.url} alt={alt(openIndex!)} className={styles.full} />
            <div className={styles.controls}>
              <Button
                variant="secondary"
                onClick={() => setOpenIndex(openIndex! - 1)}
                disabled={openIndex === 0}
              >
                Önceki
              </Button>
              <span className={styles.counter} aria-live="polite">
                {openIndex! + 1} / {images.length}
              </span>
              <Button
                variant="secondary"
                onClick={() => setOpenIndex(openIndex! + 1)}
                disabled={openIndex === last}
              >
                Sonraki
              </Button>
              <Button variant="text" onClick={() => setOpenIndex(null)}>
                Kapat
              </Button>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
