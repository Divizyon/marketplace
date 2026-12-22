"use client";

import { useState } from "react";
import { is_light_under_text } from "../cover-ink";

/**
 * Afiş kapağı: açık renkliyse `data-light` alır, kart yazısı koyuya döner (`CollectionCard.module.css`).
 * Görsel React bağlanmadan önce inmiş olabilir; bu yüzden hem `ref` hem `onLoad` ölçer.
 */
export function CollectionCardCover({ url, className }: { url: string; className: string }) {
  const [light, set_light] = useState(false);
  const measure = (image: HTMLImageElement | null) => {
    if (image?.complete) set_light(is_light_under_text(image));
  };
  return (
    // İmzalı adres kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={measure}
      src={url}
      alt=""
      loading="lazy"
      crossOrigin="anonymous"
      data-light={light || undefined}
      onLoad={(event) => measure(event.currentTarget)}
      className={className}
    />
  );
}
