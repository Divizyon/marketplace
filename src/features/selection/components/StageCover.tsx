"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./PresentationStage.module.css";

/**
 * Sahne kapağı (AC-4.2.3-04): oran bozulmadan sığar. Kapak yoksa ya da yüklenemezse (imza süresi
 * dolmuş, dosya yok) varsayılan görsel çizilir; bozuk görsel simgesi hiçbir koşulda görünmez.
 * Hidrasyondan önce oluşan hata olayı React'e ulaşmadığı için ilk çizimde `complete` ile de bakılır
 * (shared/product-card · CoverImage kalıbı). Kaynak değişince sıfırlanması için `key={src}` verilir.
 */
export function StageCover({ src, name }: { src: string | null; name: string }) {
  const [failed, set_failed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth === 0) set_failed(true);
  }, []);

  if (!src || failed) {
    return (
      <div
        aria-hidden="true"
        data-testid="stage-cover-placeholder"
        className={`${styles.cover} ${styles.placeholder}`}
      >
        <span className={styles.initial}>{name.trim().charAt(0).toLocaleUpperCase("tr")}</span>
      </div>
    );
  }
  return (
    // İmzalı kısa ömürlü URL ya da önbellekten blob: next/image kullanılmaz. Ad başlıkta okunur.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={src}
      alt=""
      loading="eager"
      className={styles.cover}
      onError={() => set_failed(true)}
    />
  );
}
