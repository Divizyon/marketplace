import type { Result } from "@/shared/result";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import type { ShowcaseProduct } from "../types";
import { ProductCard } from "./ProductCard";
import { RetryButton } from "./RetryButton";

type Props = {
  result: Result<ShowcaseProduct[]>;
  /** Filtre seçiliyse boş sonuç "hiç ürün yok" değil "eşleşen yok" demektir (AC-3.4.1-02). */
  filtered?: boolean;
};

export function ProductGridView({ result, filtered = false }: Props) {
  if (!result.ok) {
    return (
      <div className="stack">
        <ErrorMessage message={result.error} />
        <div>
          <RetryButton />
        </div>
      </div>
    );
  }
  if (result.data.length === 0) {
    return filtered ? (
      <p className="muted" role="status">
        Seçilen filtrelerle eşleşen ürün bulunamadı.
      </p>
    ) : (
      <p className="muted">Henüz yayımlanmış ürün yok.</p>
    );
  }

  return (
    <ul className="grid">
      {result.data.map((product) => (
        <li key={product.id}>
          <ProductCard product={product} />
        </li>
      ))}
    </ul>
  );
}
