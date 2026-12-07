import type { Result } from "@/shared/result";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import type { ShowcaseProduct } from "../types";
import { ProductCard } from "./ProductCard";
import { RetryButton } from "./RetryButton";

export function ProductGridView({ result }: { result: Result<ShowcaseProduct[]> }) {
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
    return <p className="muted">Henüz yayımlanmış ürün yok.</p>;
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
