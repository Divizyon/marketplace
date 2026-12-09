import Link from "next/link";
import type { Result } from "@/shared/result";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import type { ShowcasePage } from "../types";
import { ProductCard } from "./ProductCard";
import { RetryButton } from "./RetryButton";

type Props = {
  result: Result<ShowcasePage>;
  /** Filtre seçiliyse boş sonuç "hiç ürün yok" değil "eşleşen yok" demektir (AC-3.4.1-02). */
  filtered?: boolean;
  /** Arama metni varsa boş sonuçta arama mesajı ve sıfırlama bağlantısı çıkar (AC-3.4.2-02). */
  searched?: boolean;
  /** "Aramayı ve Filtreleri Sıfırla" adresi: arama ve filtreler kalkar, sıralama korunur. */
  resetHref?: string;
};

export function ProductGridView({
  result,
  filtered = false,
  searched = false,
  resetHref = "/",
}: Props) {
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
  if (result.data.products.length === 0) {
    if (searched) {
      return (
        <div className="stack">
          <p className="muted" role="status">
            Aramanızla eşleşen ürün bulunamadı
          </p>
          <div>
            <Link href={resetHref} scroll={false}>
              Aramayı ve Filtreleri Sıfırla
            </Link>
          </div>
        </div>
      );
    }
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
      {result.data.products.map((product) => (
        <li key={product.id}>
          <ProductCard product={product} />
        </li>
      ))}
    </ul>
  );
}
