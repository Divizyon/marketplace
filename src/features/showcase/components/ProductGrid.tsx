import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { listPublishedProducts } from "../queries";
import { ProductCard } from "./ProductCard";
import { RetryButton } from "./RetryButton";

/**
 * Veri çeken sunucu bileşeni. Sayfada <Suspense> içinde kullanılır.
 * Yükleme hatası ile boş sonuç FARKLI mesajlarla gösterilir (AC-3.3.2-02).
 * Hata durumunda sayfa yenilenmeden çalışan "Yeniden Dene" gösterilir (AC-3.3.2-01).
 * TODO: filtre/arama/sıralama URL'den (US-3.4.x).
 */
export async function ProductGrid() {
  const result = await listPublishedProducts();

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
