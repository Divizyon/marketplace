import type { ReactNode } from "react";
import badge from "@/shared/ui/badge.module.css";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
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
   * Ürünün platformu (AC-3.3.1-02). İsteğe bağlıdır; verilmezse ya da `null` ise gösterilmez.
   * Simge yerine erişilebilir metin etiketidir (Tech Lead kararı, 9 Ara): yeni paket eklenmez.
   */
  platform?: ProductCardPlatform | null;
};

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
}: {
  product: ProductCardData;
  overlay?: ReactNode;
}) {
  const initial = product.name.trim().charAt(0).toLocaleUpperCase("tr-TR");
  return (
    <div className={styles.card} data-card="">
      {product.coverUrl === undefined ? null : product.coverUrl ? (
        // İmzalı URL kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz.
        // Ürün adı başlıkta okunduğu için görsel süs olarak işaretlenir.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={product.coverUrl}
          alt=""
          loading="lazy"
          className={styles.media}
          data-card-media=""
        />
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
        {product.category || product.maturity ? (
          <p className={badge.badges} data-card-meta="">
            {product.category ? <span className={badge.badge}>{product.category}</span> : null}
            {product.maturity ? (
              <span className={`${badge.badge} ${badge.accent}`}>
                {MATURITY_LABELS[product.maturity]}
              </span>
            ) : null}
          </p>
        ) : null}
        <h3 className={styles.name} data-card-name="">
          {product.name}
        </h3>
        <p className={styles.summary} data-card-meta="">
          {product.summary}
        </p>
        {product.platform ? (
          <p className={styles.footer} data-card-meta="">
            <span title={`Platform: ${product.platform.label}`}>
              <span className="visually_hidden">Platform: </span>
              {product.platform.label}
            </span>
          </p>
        ) : null}
      </div>
      {overlay}
    </div>
  );
}
