"use client";

import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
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
  /** İkon (T-156): logo; yoksa ya da kapakla aynıysa ikon çizilmez. */
  icon: string | null;
  /** Son 30 günün görüntülenmesi; verilmezse çizilmez. */
  views?: number;
};

/** Fare kartın üzerinde bu kadar durursa bilgi kartı açılır (T-183, ürün sahibi kararı). */
const PREVIEW_DELAY_MS = 1500;
const MIN_WIDTH = 480;
const GROWTH = 1.4;
const EDGE = 12;
/** Mobil düzenin sınırı (layout.module.css): altında üst ve sekme çubuğu yüzer, kart açılmaz. */
const MOBILE_MAX = 680;

/** İçerik alanı: kenar menüsünün sağı, yapışkan üst çubuğun altı. */
function contentArea() {
  const main = document.querySelector("main");
  const box = main?.getBoundingClientRect();
  return {
    left: (box?.left ?? 0) + EDGE,
    right: (box?.right ?? window.innerWidth) - EDGE,
    top: Math.max(main?.previousElementSibling?.getBoundingClientRect().bottom ?? 0, 0) + EDGE,
  };
}

/** Bilgi kartı, kartın ortasından ve boyundan büyür; içerik alanının yanlarından taşmaz. */
function placeOver(card: DOMRect): CSSProperties {
  const area = contentArea();
  const width = Math.min(Math.max(card.width * GROWTH, MIN_WIDTH), area.right - area.left);
  const center = card.left + card.width / 2;
  const left = Math.min(Math.max(center - width / 2, area.left), area.right - width);
  return {
    left,
    top: card.top + card.height / 2,
    width,
    transformOrigin: `${center - left}px 50%`,
    "--from": card.width / width,
  } as CSSProperties;
}

/** Dikeyde karta ortalar, üst çubuğun altında ve ekranda tutar (boyu ancak çizilince bilinir). */
function centerOnScreen(node: HTMLElement | null) {
  if (!node) return;
  const lowest = window.innerHeight - node.offsetHeight - EDGE;
  const top = Math.min(node.offsetTop - node.offsetHeight / 2, lowest);
  node.style.top = `${Math.max(top, contentArea().top)}px`;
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

  // Esc ya da basmayla kapatıldı: fare çıkıp dönene kadar yeniden büyümez.
  const dismissed = useRef(false);

  const close = () => {
    setCard(null);
    setPlace(null);
  };

  const dismiss = () => {
    dismissed.current = true;
    close();
  };
  const arm = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse" && window.innerWidth > MOBILE_MAX && !dismissed.current) {
      setCard(event.currentTarget.firstElementChild);
    }
  };

  useEffect(() => {
    if (!card) return;
    // Kaydırma kartı farenin altından çekmiş olabilir ve tarayıcı bunu her zaman bildirmez.
    const open = () =>
      card.matches(":hover") ? setPlace(placeOver(card.getBoundingClientRect())) : close();
    let timer = window.setTimeout(open, PREVIEW_DELAY_MS);
    // Kartı taşıyan kap kayınca kapanır, sayaç baştan başlar: fare aynı kartta kalınca tarayıcı
    // yeni bir giriş olayı göndermez. Vitrin karuseli kendi kendine kayar, o sayılmaz.
    const onScroll = (event: Event) => {
      if (!(event.target as Node).contains(card)) return;
      setPlace(null);
      window.clearTimeout(timer);
      timer = window.setTimeout(open, PREVIEW_DELAY_MS);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      dismissed.current = true;
      close();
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
        dismissed.current = false;
        arm(event);
      }}
      // Farenin altındaki öğe silinince (giriş animasyonu, bilgi kartı) pointerenter gelmez.
      onPointerOver={arm}
      onPointerLeave={close}
      onPointerDown={() => {
        if (!place) dismiss();
      }}
      onClick={dismiss}
    >
      {children}
      {place
        ? createPortal(
            <div ref={centerOnScreen} className={styles.peek} style={place} data-product-peek="">
              {/* Aynı ürünün klavye durağı karttadır; bilgi kartı ikinci bir durak eklemez. */}
              <Link
                href={`/showcase/${product.slug}`}
                prefetch={false}
                tabIndex={-1}
                className={styles.link}
              >
                <ProductCover name={product.name} src={product.cover} className={styles.cover} />
                <span className={styles.head}>
                  {product.icon && product.icon !== product.cover ? (
                    <AppIcon name={product.name} coverUrl={product.icon} />
                  ) : null}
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
