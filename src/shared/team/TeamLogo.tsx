"use client";

import { useEffect, useRef, useState } from "react";
import { team_initials } from "./initials";
import styles from "./TeamLogo.module.css";

/**
 * Ekip logosu; logo yoksa ya da açılamazsa ekip adının baş harfleri (AC-7.3.2-02). Ekip adı her
 * yerde logonun yanında yazdığı için logo süs olarak işaretlenir.
 */
export function TeamLogo({ name, url }: { name: string; url: string | null }) {
  const [failed_url, set_failed_url] = useState<string | null>(null);
  const ref = useRef<HTMLImageElement>(null);

  // Hidrasyondan önce oluşan yükleme hatası React'e ulaşmaz.
  useEffect(() => {
    const img = ref.current;
    if (url && img?.complete && img.naturalWidth === 0) set_failed_url(url);
  }, [url]);

  if (!url || failed_url === url) {
    return (
      <span aria-hidden="true" className={`${styles.logo} ${styles.initials}`}>
        {team_initials(name)}
      </span>
    );
  }
  return (
    // İmzalı adres kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz.
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={ref} src={url} alt="" className={styles.logo} onError={() => set_failed_url(url)} />
  );
}
