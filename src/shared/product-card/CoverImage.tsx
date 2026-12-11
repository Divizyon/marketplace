"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./ProductCard.module.css";

/**
 * Kart kapağı. İmzalı URL süresi dolarsa ya da dosya silinmişse tarayıcı boş kutu bırakır; bu durumda
 * kapak yokmuş gibi yer tutucu çizilir (DESIGN.md · Ürün kartı). Hidrasyondan önce oluşan hata
 * olayı React'e ulaşmadığı için ilk çizimde `complete` ile de bakılır.
 */
export function CoverImage({ src, initial }: { src: string; initial: string }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth === 0) setFailed(true);
  }, []);

  if (failed) {
    return (
      <div
        aria-hidden="true"
        data-testid="cover-placeholder"
        className={`${styles.media} ${styles.placeholder}`}
        data-card-media=""
      >
        <span className={styles.initial}>{initial}</span>
      </div>
    );
  }

  return (
    // İmzalı URL kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz.
    // Ürün adı başlıkta okunduğu için görsel süs olarak işaretlenir.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={src}
      alt=""
      loading="lazy"
      className={styles.media}
      data-card-media=""
      onError={() => setFailed(true)}
    />
  );
}
