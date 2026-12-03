import Link from "next/link";
import { MATURITY_LABELS } from "@/shared/product-status";
import type { ShowcaseProduct } from "../types";

/** Saf bileşen: veri çekmez, sadece prop gösterir → kolay test edilir. */
export function ProductCard({ product }: { product: ShowcaseProduct }) {
  return (
    <Link href={`/showcase/${product.slug}`} className="card">
      {/* TODO: kapak görseli (imzalı URL, 16:9) — medya bucket'ı bekleniyor (2 Ara hedefi kaçtı, yeni tarih belirlenecek; ADR v8 §4.3) */}
      <h3>{product.name}</h3>
      <p>{product.summary}</p>
      <p className="muted">
        {product.category}
        {product.maturity ? (
          <>
            {" "}
            · <span className="badge">{MATURITY_LABELS[product.maturity]}</span>
          </>
        ) : null}
      </p>
    </Link>
  );
}
