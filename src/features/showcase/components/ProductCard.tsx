import Link from "next/link";
import {
  ProductCard as ProductCardContent,
  productCardOverlayClass,
} from "@/shared/product-card/ProductCard";
import { DEFAULT_SORT, showcaseHref } from "../filters";
import type { ShowcaseProduct } from "../types";

type Props = {
  product: ShowcaseProduct;
  /**
   * Kapağın kısa ömürlü imzalı URL'si (AC-3.3.1-02). `null`: kapak yok ya da okunamadı, kart
   * yer tutucu çizer. Verilmezse kapak alanı çizilmez.
   */
  coverUrl?: string | null;
};

/** Kategori etiketinin adresi: yalnızca o kategori seçili, arama ve diğer filtreler temiz. */
function categoryHref(category: string): string {
  return showcaseHref({
    q: "",
    sort: DEFAULT_SORT,
    page: 1,
    category: [category],
    maturity: [],
    platform: [],
    source: [],
    technology: [],
    sprint: [],
    period: [],
  });
}

/**
 * Vitrin kartı: kartın tamamı tıklanır (kartın üstünü kaplayan bağlantı, DESIGN.md · Ürün kartı ·
 * Tıklama). İstisna: kategori etiketi ayrı bir bağlantıdır ve o kategoriyle filtreler; olgunluk
 * etiketi (Beta vb.) tıklanamaz ve seçilemez.
 */
export function ProductCard({ product, coverUrl }: Props) {
  return (
    <ProductCardContent
      categoryHref={product.category ? categoryHref(product.category) : undefined}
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
