import type { CSSProperties } from "react";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";

/** Kartta gösterilen platform: sözlük kodu ve görünen etiketi. */
export type ProductCardPlatform = { code: string; label: string };

/** Kartta gösterilen alanlar. Yalnızca herkese açık alanlar (ADR v8 §2). */
export type ProductCardData = {
  name: string;
  summary: string;
  category: string;
  maturity: Maturity | null;
  /**
   * Kapak görselinin kısa ömürlü imzalı URL'si (AC-3.3.1-02, ADR v8 §4.3). İsteğe bağlıdır:
   * - verilmezse (`undefined`) kapak alanı hiç çizilmez, kart bugünkü görünümünü korur;
   * - `null` ise (kapak yok ya da imzası üretilemedi) nötr bir yer tutucu çizilir.
   */
  coverUrl?: string | null;
  /**
   * Ürünün platformu (AC-3.3.1-02). İsteğe bağlıdır; verilmezse ya da `null` ise gösterilmez.
   * Simge yerine erişilebilir metin etiketidir (Tech Lead kararı, 9 Ara): yeni paket eklenmez.
   */
  platform?: ProductCardPlatform | null;
};

// Kapak 16:9 kutuya kırpılmadan sığdırılır; yer tutucu aynı kutuyu tutar, kartlar hizalı kalır.
const COVER_BOX: CSSProperties = {
  display: "block",
  width: "100%",
  aspectRatio: "16 / 9",
  objectFit: "cover",
  borderRadius: "0.25rem",
};
const PLACEHOLDER: CSSProperties = { ...COVER_BOX, background: "var(--border)" };

// Ekran okuyucuya okunur, ekranda görünmez (paylaşılan bir yardımcı sınıf yok).
const SCREEN_READER_ONLY: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
};

/**
 * ORTAK ÜRÜN KARTI İÇERİĞİ — vitrin ve inceleme aynı görünümü kullanır.
 * Saf bileşendir ve bağlantı ya da kapsayıcı içermez: çağıran kendi sarmalayıcısını verir
 * (vitrin `<Link className="card">`, inceleme kendi kapsayıcısı).
 * Kapak ve platform isteğe bağlıdır: onları vermeyen çağrılar aynı görünümü korur.
 */
export function ProductCard({ product }: { product: ProductCardData }) {
  return (
    <>
      {product.coverUrl === undefined ? null : product.coverUrl ? (
        // İmzalı URL kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz.
        // Ürün adı başlıkta okunduğu için görsel süs olarak işaretlenir.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={product.coverUrl} alt="" loading="lazy" style={COVER_BOX} />
      ) : (
        <div aria-hidden="true" data-testid="cover-placeholder" style={PLACEHOLDER} />
      )}
      <h3>{product.name}</h3>
      <p>{product.summary}</p>
      <p className="muted">
        {product.category}
        {product.platform ? (
          <>
            {" "}
            ·{" "}
            <span title={`Platform: ${product.platform.label}`}>
              <span style={SCREEN_READER_ONLY}>Platform: </span>
              {product.platform.label}
            </span>
          </>
        ) : null}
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
