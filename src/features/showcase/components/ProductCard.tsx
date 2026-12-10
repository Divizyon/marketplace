import Link from "next/link";
import {
  ProductCard as ProductCardContent,
  productCardOverlayClass,
} from "@/shared/product-card/ProductCard";
import type { ShowcaseProduct } from "../types";

type Props = {
  product: ShowcaseProduct;
  /**
   * Kapağın kısa ömürlü imzalı URL'si (AC-3.3.1-02). `null`: kapak yok ya da okunamadı, kart
   * yer tutucu çizer. Verilmezse kapak alanı çizilmez.
   */
  coverUrl?: string | null;
};

/**
 * Vitrin kartı: kartın tamamı tıklanır. Kartın üstünü kaplayan tek bir bağlantı vardır
 * (DESIGN.md · Ürün kartı · Tıklama); kart içinde başka tıklanabilir öğe yoktur.
 */
export function ProductCard({ product, coverUrl }: Props) {
  return (
    <ProductCardContent
      product={coverUrl === undefined ? product : { ...product, coverUrl }}
      overlay={
        <Link
          href={`/showcase/${product.slug}`}
          className={productCardOverlayClass}
          aria-label={`${product.name} ürününü incele`}
        />
      }
    />
  );
}
