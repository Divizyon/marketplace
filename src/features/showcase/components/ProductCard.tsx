import Link from "next/link";
import { ProductCard as ProductCardContent } from "@/shared/product-card/ProductCard";
import type { ShowcaseProduct } from "../types";

type Props = {
  product: ShowcaseProduct;
  /**
   * Kapağın kısa ömürlü imzalı URL'si (AC-3.3.1-02). `null`: kapak yok ya da okunamadı, kart nötr
   * yer tutucu çizer. Verilmezse kapak alanı çizilmez.
   */
  coverUrl?: string | null;
};

/** Vitrin kartı: ortak kart içeriğini ürün sayfasına giden bağlantıyla sarar. */
export function ProductCard({ product, coverUrl }: Props) {
  return (
    <Link href={`/showcase/${product.slug}`} className="card">
      <ProductCardContent product={coverUrl === undefined ? product : { ...product, coverUrl }} />
    </Link>
  );
}
