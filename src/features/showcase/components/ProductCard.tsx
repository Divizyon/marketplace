import Link from "next/link";
import {
  ProductCard as ProductCardContent,
  productCardOverlayClass,
} from "@/shared/product-card/ProductCard";
import { DEFAULT_SORT, showcaseHref } from "../filters";
import type { ShowcasePeriod } from "../periods";
import type { ShowcaseProduct } from "../types";

type Props = {
  product: ShowcaseProduct & { category_code?: string };
  /**
   * Kapağın kısa ömürlü imzalı URL'si (AC-3.3.1-02). `null`: kapak yok ya da okunamadı, kart
   * yer tutucu çizer. Verilmezse kapak alanı çizilmez.
   */
  coverUrl?: string | null;
  /**
   * Ürünün dönemi (AC-6.3.3-01). Etiket o dönemle filtreleyen bağlantıdır (AC-6.3.3-02); dönemsiz
   * üründe verilmez, etiket çizilmez.
   */
  period?: ShowcasePeriod;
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
 * Tıklama). İstisna: kategori ve dönem etiketleri ayrı bağlantılardır ve o kategoriyle ya da
 * dönemle filtreler; olgunluk etiketi (Beta vb.) tıklanamaz ve seçilemez.
 */
export function ProductCard({ product, coverUrl, period }: Props) {
  const category_code = product.category_code ?? product.category;
  return (
    <ProductCardContent
      categoryHref={category_code ? categoryHref(category_code) : undefined}
      period={period}
      product={coverUrl === undefined ? product : { ...product, coverUrl }}
      iconTransitionName={`icon-${product.slug}`}
      overlay={
        <Link
          href={`/showcase/${product.slug}`}
          prefetch={false}
          className={productCardOverlayClass}
          aria-label={`${product.name} ürününü incele`}
        />
      }
    />
  );
}
