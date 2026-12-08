import Link from "next/link";
import { ProductCard as ProductCardContent } from "@/shared/product-card/ProductCard";
import type { ShowcaseProduct } from "../types";

/** Vitrin kartı: ortak kart içeriğini ürün sayfasına giden bağlantıyla sarar. */
export function ProductCard({ product }: { product: ShowcaseProduct }) {
  return (
    <Link href={`/showcase/${product.slug}`} className="card">
      <ProductCardContent product={product} />
    </Link>
  );
}
