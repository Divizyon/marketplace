import Link from "next/link";
import type { ReactNode } from "react";
import badge from "@/shared/ui/badge.module.css";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import { CardText } from "./CardText";
import { CoverImage } from "./CoverImage";
import styles from "./ProductCard.module.css";

/** Kartta gösterilen platform: sözlük kodu ve görünen etiketi. */
export type ProductCardPlatform = { code: string; label: string };

/** Kartta gösterilen alanlar. Yalnızca herkese açık alanlar (ADR v8 §2). */
export type ProductCardData = {
  name: string;
  summary: string;
  category: string;
  maturity: Maturity | null;
  /**
   * Kapak görselinin kısa ömürlü imzalı URL'si (AC-3.3.1-02, ADR v8 §4.3). İsteğe bağlıdır:
   * - verilmezse (`undefined`) kapak alanı hiç çizilmez;
   * - `null` ise (kapak yok ya da imzası üretilemedi) yer tutucu çizilir: çapraz çizgi deseni ve
   *   ortada ürün adının ilk harfi (DESIGN.md · Ürün kartı).
   */
  coverUrl?: string | null;
  /**
   * Ürünün platformları (AC-3.3.1-02, T-001). Sözlük sırasıyla; boş ya da verilmezse çizilmez.
   * Simge yerine erişilebilir metin etiketleridir (`DESIGN.md`: "Web · Mobil · Masaüstü").
   */
  platforms?: readonly ProductCardPlatform[];
  /** Geçiş uyumu için tekil platform; `platforms` verilmediyse kullanılır. */
  platform?: ProductCardPlatform | null;
};

/**
 * Ürünün dönemi (US-6.3.3): görünen ad ve verilirse filtre adresi. Dönemsiz üründe verilmez,
 * etiket hiç çizilmez (AC-6.3.3-02).
 */
export type ProductCardPeriod = { name: string; href?: string };

/** Vitrin kartının tamamını kaplayan bağlantının sınıfı (DESIGN.md · Ürün kartı · Tıklama). */
export const productCardOverlayClass = styles.overlay;

/**
 * ORTAK ÜRÜN KARTI — vitrin ve inceleme aynı görünümü kullanır (DESIGN.md · Ürün kartı).
 * Saf bileşendir ve kendisi bağlantı içermez. Vitrin kartın tamamını tıklanır yapmak için
 * `overlay`'e `productCardOverlayClass` sınıflı tek bir bağlantı verir; inceleme önizlemesi vermez.
 * Kapak ve platform isteğe bağlıdır.
 *
 * Mobil ızgaradaki büyük/küçük kart düzeni için parçalar `data-card-*` öznitelikleri taşır; ızgara
 * bunları seçer.
 */
export function ProductCard({
  product,
  overlay,
  categoryHref,
  period,
}: {
  product: ProductCardData;
  overlay?: ReactNode;
  /** Verilirse kategori etiketi bu adrese giden bağlantı olur (vitrin: kategoriyle filtre). */
  categoryHref?: string;
  /**
   * Dönem etiketi (AC-6.3.3-01). `href` verilirse etiket o dönemle filtreleyen bağlantı olur
   * (kategori etiketi kalıbı). Rozet satırındadır ve `data-card-period` taşır: mobil ızgarada
   * diğer rozetler gizlenir, dönem rozeti görünür kalır (DESIGN.md · Ürün ızgarası: mobil).
   */
  period?: ProductCardPeriod | null;
}) {
  const initial = product.name.trim().charAt(0).toLocaleUpperCase("tr-TR");
  const platformList =
    product.platforms && product.platforms.length > 0
      ? product.platforms
      : product.platform
        ? [product.platform]
        : [];
  const platformText = platformList.map((p) => p.label).join(" · ");
  return (
    <div className={styles.card} data-card="">
      {product.coverUrl === undefined ? null : product.coverUrl ? (
        <CoverImage src={product.coverUrl} initial={initial} />
      ) : (
        <div
          aria-hidden="true"
          data-testid="cover-placeholder"
          className={`${styles.media} ${styles.placeholder}`}
          data-card-media=""
        >
          <span className={styles.initial}>{initial}</span>
        </div>
      )}
      <div className={styles.body} data-card-body="">
        {product.category || product.maturity || period ? (
          <p className={badge.badges} data-card-meta="">
            {product.category ? (
              categoryHref ? (
                <Link
                  href={categoryHref}
                  className={`${badge.badge} ${styles.tag}`}
                  aria-label={`${product.category} kategorisindeki ürünleri listele`}
                >
                  {product.category}
                </Link>
              ) : (
                <span className={badge.badge}>{product.category}</span>
              )
            ) : null}
            {product.maturity ? (
              <span className={`${badge.badge} ${badge.accent}`}>
                {MATURITY_LABELS[product.maturity]}
              </span>
            ) : null}
            {period ? (
              period.href ? (
                <Link
                  href={period.href}
                  className={`${badge.badge} ${styles.tag}`}
                  aria-label={`${period.name} dönemindeki ürünleri listele`}
                  title={period.name}
                  data-card-period=""
                >
                  {period.name}
                </Link>
              ) : (
                <span className={badge.badge} title={period.name} data-card-period="">
                  {period.name}
                </span>
              )
            ) : null}
          </p>
        ) : null}
        <CardText as="h3" className={styles.name} data-card-name="">
          {product.name}
        </CardText>
        <CardText as="p" className={styles.summary} data-card-meta="">
          {product.summary}
        </CardText>
        {platformText ? (
          <p className={styles.footer} data-card-meta="">
            <span title={`Platform: ${platformText}`}>
              <span className="visually_hidden">Platform: </span>
              {platformText}
            </span>
          </p>
        ) : null}
      </div>
      {overlay}
    </div>
  );
}
