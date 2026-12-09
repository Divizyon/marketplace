import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";

/** Kartta gösterilen alanlar. Yalnızca herkese açık alanlar (ADR v8 §2). */
export type ProductCardData = {
  name: string;
  summary: string;
  category: string;
  maturity: Maturity | null;
};

/**
 * ORTAK ÜRÜN KARTI İÇERİĞİ — vitrin ve inceleme aynı görünümü kullanır.
 * Saf bileşendir ve bağlantı ya da kapsayıcı içermez: çağıran kendi sarmalayıcısını verir
 * (vitrin `<Link className="card">`, inceleme kendi kapsayıcısı).
 */
export function ProductCard({ product }: { product: ProductCardData }) {
  return (
    <>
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
    </>
  );
}
