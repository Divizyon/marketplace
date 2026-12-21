"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { CoverImage } from "@/shared/product-card/CoverImage";
import { AppIcon } from "@/shared/product-card/AppIcon";
import { initialOf, toneOf } from "@/shared/ui/CategoryGlyph";
import tone from "@/shared/ui/tone.module.css";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import { WheelStrip } from "@/shared/ui/WheelStrip";
import styles from "./PosterStrip.module.css";

export type PosterProduct = {
  id: string;
  slug: string;
  name: string;
  summary: string;
  category: string;
  maturity: Maturity | null;
  /** Kapak URL'si; `null` kapak yok ya da okunamadı (baş harf çizilir). */
  cover: string | null;
};

/** İmleç bir posterin üzerinde bu kadar durursa ayrıntı kartı açılır (ürün sahibi isteği). */
const PREVIEW_DELAY_MS = 1500;
const PREVIEW_WIDTH = 340;
const EDGE = 12;

/** Kapak ya da kapak yoksa ürüne özgü tonda büyük baş harf. */
export function PosterArt({ product, className }: { product: PosterProduct; className: string }) {
  const placeholder = (
    <span
      aria-hidden="true"
      data-tone={toneOf(product.name)}
      className={`${className} ${tone.tone} ${styles.letter}`}
    >
      {initialOf(product.name)}
    </span>
  );
  return product.cover ? (
    <CoverImage src={product.cover} className={className} fallback={placeholder} />
  ) : (
    placeholder
  );
}

type Preview = { product: PosterProduct; style: CSSProperties };

function previewAt(product: PosterProduct, card: DOMRect): Preview {
  const width = Math.min(PREVIEW_WIDTH, window.innerWidth - 2 * EDGE);
  const left = Math.min(
    Math.max(card.left + card.width / 2 - width / 2, EDGE),
    window.innerWidth - width - EDGE,
  );
  const top = Math.max(card.top - 28, EDGE);
  return {
    product,
    style: {
      left,
      top,
      width,
      // Kart posterin yerinden ve boyundan büyür.
      transformOrigin: `${card.left + card.width / 2 - left}px ${card.top + card.height / 2 - top}px`,
      "--from": card.width / width,
    } as CSSProperties,
  };
}

/**
 * Poster rafı (DESIGN.md · Poster rafı): çoğu görsel olan dikey kartlar, altında ad ve yalnız
 * kategori. Fareyle bir posterin üzerinde 1,5 sn durunca ürün büyüyerek ayrıntılarını gösterir;
 * ayrıntı kartı da ürün sayfasını açar. Dokunmatik ekranda yalnız bağlantıdır.
 */
export function PosterStrip({ products }: { products: readonly PosterProduct[] }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const strip = useRef<HTMLUListElement>(null);
  // Raf sonunda (ya da taşma yoksa) soluklaşma kalkar.
  const [atEnd, setAtEnd] = useState(true);

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const update = () => setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [products.length]);

  useEffect(() => {
    if (!preview) return;
    const close = () => setPreview(null);
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    window.addEventListener("scroll", close, { capture: true, passive: true });
    window.addEventListener("resize", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", close, { capture: true });
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [preview]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const wait = (product: PosterProduct, card: HTMLElement) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(
      () => setPreview(previewAt(product, card.getBoundingClientRect())),
      PREVIEW_DELAY_MS,
    );
  };

  return (
    <>
      <WheelStrip ref={strip} className={styles.strip} data-end={atEnd}>
        {products.map((product, index) => (
          <li key={product.id} style={{ "--i": Math.min(index, 6) } as CSSProperties}>
            <Link
              href={`/showcase/${product.slug}`}
              prefetch={false}
              className={styles.poster}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") wait(product, event.currentTarget);
              }}
              onPointerLeave={() => window.clearTimeout(timer.current)}
              onPointerDown={() => window.clearTimeout(timer.current)}
            >
              <PosterArt product={product} className={styles.art} />
              <span className={styles.name}>{product.name}</span>
              <span className={styles.category}>{product.category}</span>
            </Link>
          </li>
        ))}
      </WheelStrip>
      {preview
        ? createPortal(
            <div
              className={styles.preview}
              style={preview.style}
              onPointerLeave={() => setPreview(null)}
            >
              <Link
                href={`/showcase/${preview.product.slug}`}
                prefetch={false}
                className={styles.preview_link}
                onClick={() => setPreview(null)}
              >
                <PosterArt product={preview.product} className={styles.preview_art} />
                <span className={styles.preview_body}>
                  <span className={styles.preview_head}>
                    <AppIcon
                      name={preview.product.name}
                      coverUrl={preview.product.cover}
                      size="sm"
                    />
                    <span className={styles.preview_titles}>
                      <span className={styles.preview_name}>{preview.product.name}</span>
                      <span className={styles.preview_tags}>
                        {preview.product.category ? <span>{preview.product.category}</span> : null}
                        {preview.product.maturity ? (
                          <span className={styles.pill}>
                            {MATURITY_LABELS[preview.product.maturity]}
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </span>
                  {preview.product.summary ? (
                    <span className={styles.preview_summary}>{preview.product.summary}</span>
                  ) : null}
                </span>
              </Link>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
