import { formatDate } from "@/shared/format";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";

/**
 * ORTAK ÜRÜN DETAY BİLEŞENİ — vitrin ve inceleme önizlemesi aynı bileşeni kullanır (ADR v8 §4.3).
 * Saf bileşendir: veri çekmez, yetki bilmez. Yetki ve durum kontrolü çağıran sunucu kodundadır.
 *
 * TODO: galeri (imzalı URL), bağlantılar, ekip üyeleri, video, destek e-postası (AC-3.1.1-02, AC-3.2.1-*).
 */
export type ProductDetailData = {
  name: string;
  summary: string;
  description: string;
  category: string;
  maturity: Maturity | null;
  updatedAt: string;
  isArchived: boolean;
};

export function ProductDetail({ product }: { product: ProductDetailData }) {
  return (
    <article className="stack">
      {product.isArchived ? <span className="badge">Arşiv</span> : null}
      <h1>{product.name}</h1>
      <p>{product.summary}</p>
      <p className="muted">
        {product.category}
        {product.maturity ? ` · ${MATURITY_LABELS[product.maturity]}` : null} · Son güncelleme{" "}
        {formatDate(product.updatedAt)}
      </p>
      {/* TODO: Markdown kütüphanesi seçilince güvenli alt kümeyle HTML'e çevrilecek (ADR v8 §4.1).
          O zamana kadar düz metin: ham HTML ve betik asla çalıştırılmaz. */}
      <div style={{ whiteSpace: "pre-line" }}>{product.description}</div>
    </article>
  );
}
