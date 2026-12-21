import Link from "next/link";
import { ThumbsUp } from "lucide-react";
import type { ReactNode } from "react";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import { AppIcon } from "./AppIcon";
import { CardText } from "./CardText";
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
   * Kapak görselinin kısa ömürlü imzalı URL'si (AC-3.3.1-02, ADR v8 §4.3); ikon kapaktan kırpılır.
   * - verilmezse (`undefined`) ikon ürünün baş harfiyle çizilir, görsel istenmez;
   * - `null` ise (kapak yok ya da imzası üretilemedi) aynı harf ikonu yer tutucu olarak çizilir.
   */
  coverUrl?: string | null;
  /** İkon (T-156): ürün logosu. Verilmezse ya da `null` ise ikon kapaktan çizilir. */
  iconUrl?: string | null;
  /** Ürünün platformları (AC-3.3.1-02, T-001). Sözlük sırasıyla; boş ya da verilmezse çizilmez. */
  platforms?: readonly ProductCardPlatform[];
  /** Geçiş uyumu için tekil platform; `platforms` verilmediyse kullanılır. */
  platform?: ProductCardPlatform | null;
};

/** Ürünün dönemi (US-6.3.3): görünen ad ve verilirse filtre adresi. */
export type ProductCardPeriod = { name: string; href?: string };

/** Kartın tamamını kaplayan bağlantının sınıfı (DESIGN.md · Uygulama satırı · Tıklama). */
export const productCardOverlayClass = styles.overlay;

/**
 * ORTAK ÜRÜN KARTI: "uygulama satırı" (DESIGN.md · Uygulama satırı). Vitrin, koleksiyon, profil
 * ve inceleme önizlemesi aynı görünümü kullanır. Saf bileşendir ve kendisi ürün bağlantısı içermez:
 * vitrin kartın tamamını tıklanır yapmak için `overlay`'e `productCardOverlayClass` sınıflı tek bir
 * bağlantı verir; inceleme önizlemesi vermez. Sağdaki "İncele" hapı bağlantının görsel ucudur.
 */
export function ProductCard({
  product,
  overlay,
  categoryHref,
  period,
  iconTransitionName,
  likes,
}: {
  product: ProductCardData;
  overlay?: ReactNode;
  /** Verilirse kategori etiketi bu adrese giden bağlantı olur (vitrin: kategoriyle filtre). */
  categoryHref?: string;
  /** Dönem etiketi (AC-6.3.3-01). `href` verilirse etiket o dönemle filtreleyen bağlantıdır. */
  period?: ProductCardPeriod | null;
  /** İkonun ürün sayfasındaki ikona dönüşmesi için ortak geçiş adı. */
  iconTransitionName?: string;
  /**
   * Beğeni sayısı (T-152): meta satırının sonunda küçük başparmak + sayı; 0 ya da verilmezse çizilmez.
   * Bu PR'da kartlara veri verilmiyor; takip işi koleksiyon, ekip ve profil kartları.
   */
  likes?: number;
}) {
  const platformList =
    product.platforms && product.platforms.length > 0
      ? product.platforms
      : product.platform
        ? [product.platform]
        : [];
  const platformText = platformList.map((p) => p.label).join(", ");
  // Kategori zaten platformu söylüyorsa ("web" / "Web") ikinci kez yazılmaz.
  const showPlatform =
    platformText !== "" && platformText.toLowerCase() !== product.category.trim().toLowerCase();
  const showLikes = typeof likes === "number" && likes > 0;
  const hasMeta = Boolean(
    product.category || product.maturity || period || showPlatform || showLikes,
  );

  return (
    <div className={styles.card} data-card="">
      <AppIcon
        name={product.name}
        coverUrl={product.iconUrl ?? product.coverUrl}
        transitionName={iconTransitionName}
      />
      <div className={styles.body} data-card-body="">
        <CardText as="h3" className={styles.name} data-card-name="">
          {product.name}
        </CardText>
        <CardText as="p" className={styles.summary} data-card-meta="">
          {product.summary}
        </CardText>
        {hasMeta ? (
          <p className={styles.meta}>
            {product.category ? (
              categoryHref ? (
                <Link
                  href={categoryHref}
                  className={styles.tag}
                  aria-label={`${product.category} kategorisindeki ürünleri listele`}
                >
                  {product.category}
                </Link>
              ) : (
                <span className={styles.plain}>{product.category}</span>
              )
            ) : null}
            {product.maturity ? (
              <span className={styles.maturity}>{MATURITY_LABELS[product.maturity]}</span>
            ) : null}
            {period ? (
              period.href ? (
                <Link
                  href={period.href}
                  className={styles.tag}
                  aria-label={`${period.name} dönemindeki ürünleri listele`}
                  title={period.name}
                  data-card-period=""
                >
                  {period.name}
                </Link>
              ) : (
                <span className={styles.plain} title={period.name} data-card-period="">
                  {period.name}
                </span>
              )
            ) : null}
            {showPlatform ? (
              <span className={styles.plain} title={`Platform: ${platformText}`}>
                <span className="visually_hidden">Platform: </span>
                {platformText}
              </span>
            ) : null}
            {showLikes ? (
              <span className={styles.likes} data-card-likes="">
                <ThumbsUp size={12} strokeWidth={2.4} aria-hidden />
                <span aria-hidden>{likes}</span>
                <span className="visually_hidden">{likes} beğeni</span>
              </span>
            ) : null}
          </p>
        ) : null}
      </div>
      {overlay ? (
        <span className={styles.get} aria-hidden>
          İncele
        </span>
      ) : null}
      {overlay}
    </div>
  );
}
