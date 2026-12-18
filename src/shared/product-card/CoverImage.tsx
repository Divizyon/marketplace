"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Kapak görseli. İmzalı URL süresi dolarsa ya da dosya silinmişse tarayıcı boş kutu bırakır; bu
 * durumda `fallback` (yer tutucu) çizilir. Hidrasyondan önce oluşan hata olayı React'e ulaşmadığı
 * için ilk çizimde `complete` ile de bakılır. Görsel yüklenince yumuşakça belirir.
 */
export function CoverImage({
  src,
  className,
  fallback,
}: {
  src: string;
  className?: string;
  fallback: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const ref = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const img = ref.current;
    if (!img?.complete) return;
    if (img.naturalWidth === 0) setFailed(true);
    else setLoaded(true);
  }, []);

  if (failed) return fallback;

  return (
    // İmzalı URL kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz.
    // Ürün adı başlıkta okunduğu için görsel süs olarak işaretlenir.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      className={className}
      data-card-media=""
      data-loaded={loaded}
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
    />
  );
}
