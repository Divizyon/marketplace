"use client";

import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { record_collection_product_open, record_collection_visit } from "../access-actions";
import type { VisitChannel } from "../access-channel";

type Props = {
  collection_id: string;
  channel: VisitChannel;
  /** Koleksiyonda gösterilen ürünler; tıklanan bağlantı adresindeki slug ile eşleşir. */
  products: readonly { id: string; slug: string }[];
  children: ReactNode;
};

const ignore = () => {};

/**
 * Koleksiyon sayfasını sarar (T-132 · US-8.2.4): sayfa açılınca bir ziyaret, içindeki ürün
 * bağlantısına basılınca bir ürün açılışı sayar. Sayım tarayıcıda başlar; böylece ön yükleme
 * (prefetch) ve sunucuda çizim sayılmaz. Bağlantının davranışına dokunmaz, sayım beklenmez.
 */
export function CollectionVisitTracker({ collection_id, channel, products, children }: Props) {
  const counted = useRef<string | null>(null);

  useEffect(() => {
    if (counted.current === collection_id) return;
    counted.current = collection_id;
    record_collection_visit(collection_id, channel).catch(ignore);
  }, [collection_id, channel]);

  function count_open(event: MouseEvent<HTMLDivElement>) {
    const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!(link instanceof HTMLAnchorElement)) return;
    const slug = /^\/showcase\/([^/]+)$/.exec(new URL(link.href).pathname)?.[1];
    const product = products.find((item) => encodeURIComponent(item.slug) === slug);
    if (product) record_collection_product_open(collection_id, product.id).catch(ignore);
  }

  return (
    // Yalnızca dinler (tıklanan öğe bağlantının kendisidir). Yakalama aşaması: sayım isteği
    // gezinmeden önce çıkar. `auxclick` orta tuşla yeni sekmede açmayı kapsar.
    <div
      onClickCapture={count_open}
      onAuxClickCapture={(event) => {
        if (event.button === 1) count_open(event);
      }}
    >
      {children}
    </div>
  );
}
