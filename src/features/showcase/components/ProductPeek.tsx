"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AppIcon } from "@/shared/product-card/AppIcon";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import { ProductCover } from "./ProductCover";
import { ViewCount } from "./ViewCount";
import styles from "./ProductPeek.module.css";

export type PeekProduct = {
  slug: string;
  name: string;
  summary: string;
  /** Kategorinin görünen adı. */
  category: string;
  maturity: Maturity | null;
  cover: string | null;
  /** İkon (T-156): logo; yoksa ikon kapaktan çizilir. */
  icon: string | null;
  /** Son 30 günün görüntülenmesi; verilmezse çizilmez. */
  views?: number;
};

/** Fare kartın üzerinde bu kadar durursa bilgi kartı açılır (T-183, ürün sahibi kararı). */
const PREVIEW_DELAY_MS = 1500;
const MIN_WIDTH = 380;
const EDGE = 12;

/** Bilgi kartı, kartın ortasından ve boyundan büyür; ekranın dışına taşmaz. */
function placeOver(card: DOMRect): CSSProperties {
  const width = Math.min(Math.max(card.width * 1.15, MIN_WIDTH), window.innerWidth - 2 * EDGE);
  const center = card.left + card.width / 2;
  const left = Math.min(Math.max(center - width / 2, EDGE), window.innerWidth - width - EDGE);
  const top = Math.max(card.top - 24, EDGE);
  return {
    left,
    top,
    width,
    transformOrigin: `${center - left}px ${card.top + card.height / 2 - top}px`,
    "--from": card.width / width,
  } as CSSProperties;
}

/** Kart ekranın altına taşıyorsa yukarı kaydırılır (boyu ancak çizilince bilinir). */
function keepOnScreen(node: HTMLElement | null) {
  if (!node) return;
  const highest = window.innerHeight - node.offsetHeight - EDGE;
  if (node.offsetTop > highest) node.style.top = `${Math.max(highest, EDGE)}px`;
}

/**
 * Büyüyen bilgi kartı (DESIGN.md · Bilgi kartı, T-183): sarılan ürün kartının üzerinde fare 1,5 sn
 * durunca kart yerinden büyüyüp kapağı, özeti ve görüntülenmeyi gösterir. Tıklama her iki kartta da
 * ürün sayfasını açar. Dokunmatikte ve klavyede kart yalnız bağlantıdır.
 *
 * Portal React ağacında sarmalayıcının çocuğudur: fare karttan bilgi kartına geçince `pointerleave`
 * gelmez, ikisinden de çıkınca gelir.
 */
export function ProductPeek({ product, children }: { product: PeekProduct; children: ReactNode }) {
  const [card, setCard] = useState<Element | null>(null);
  const [place, setPlace] = useState<CSSProperties | null>(null);

  const close = () => {
    setCard(null);
    setPlace(null);
  };

  useEffect(() => {
    if (!card) return;
    const timer = window.setTimeout(
      () => setPlace(placeOver(card.getBoundingClientRect())),
      PREVIEW_DELAY_MS,
    );
    // Yalnız kartı taşıyan kap kayınca kapanır; vitrin karuseli kendi kendine kayar, o sayılmaz.
    const onScroll = (event: Event) => {
      if ((event.target as Node).contains(card)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [card]);

  return (
    <div
      className={styles.anchor}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setCard(event.currentTarget.firstElementChild);
      }}
      onPointerLeave={close}
      onPointerDown={() => {
        if (!place) close();
      }}
      onClick={close}
    >
      {children}
      {place
        ? createPortal(
            <div ref={keepOnScreen} className={styles.peek} style={place} data-product-peek="">
              {/* Aynı ürünün klavye durağı karttadır; bilgi kartı ikinci bir durak eklemez. */}
              <Link
                href={`/showcase/${product.slug}`}
                prefetch={false}
                tabIndex={-1}
                className={styles.link}
              >
                <ProductCover name={product.name} src={product.cover} className={styles.cover} />
                <span className={styles.head}>
                  <AppIcon name={product.name} coverUrl={product.icon ?? product.cover} />
                  <span className={styles.titles}>
                    <span className={styles.name}>{product.name}</span>
                    <span className={styles.meta}>
                      {product.category ? <span>{product.category}</span> : null}
                      {product.maturity ? (
                        <span className={styles.maturity}>{MATURITY_LABELS[product.maturity]}</span>
                      ) : null}
                      {product.views === undefined ? null : <ViewCount count={product.views} />}
                    </span>
                  </span>
                </span>
                {product.summary ? <span className={styles.summary}>{product.summary}</span> : null}
                <span className={styles.action}>Ürün sayfasını aç</span>
              </Link>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
