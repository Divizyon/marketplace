"use client";

import { useEffect, useRef, useState } from "react";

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
      <ul className="grid">
        {images.map((image, index) => (
          <li key={image.id}>
            <button
              type="button"
              onClick={() => setOpenIndex(index)}
              aria-label={`${alt(index)}, büyüt`}
              style={{ padding: 0, background: "none", border: "none", width: "100%" }}
            >
              {/* İmzalı URL kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image.url}
                alt={alt(index)}
                loading="lazy"
                style={{ width: "100%", height: "auto", display: "block" }}
              />
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        aria-label={current ? alt(openIndex!) : "Görsel"}
        onClose={() => setOpenIndex(null)}
        style={{ maxWidth: "min(64rem, 95vw)", padding: "1rem" }}
      >
        {current ? (
          <div className="stack">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current.url}
              alt={alt(openIndex!)}
              style={{ width: "100%", height: "auto", display: "block" }}
            />
            <div style={{ display: "flex", gap: "0.5rem", justifyContent: "space-between" }}>
              <button
                type="button"
                onClick={() => setOpenIndex(openIndex! - 1)}
                disabled={openIndex === 0}
              >
                Önceki
              </button>
              <span className="muted" aria-live="polite">
                {openIndex! + 1} / {images.length}
              </span>
              <button
                type="button"
                onClick={() => setOpenIndex(openIndex! + 1)}
                disabled={openIndex === last}
              >
                Sonraki
              </button>
              <button type="button" onClick={() => setOpenIndex(null)}>
                Kapat
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
