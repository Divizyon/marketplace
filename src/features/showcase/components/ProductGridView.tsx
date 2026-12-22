import type { Result } from "@/shared/result";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { RareText } from "@/shared/ui/RareText";
import { WheelStrip } from "@/shared/ui/WheelStrip";
import { buttonClass } from "@/shared/ui/Button";
import layout from "@/shared/ui/layout.module.css";
import { SafeLink as Link } from "../safe-navigation";
import type { ShowcasePage } from "../types";
import { CategoryRows } from "./CategoryRows";
import { Pagination } from "./Pagination";
import { RetryButton } from "./RetryButton";
import { ProductTile } from "@/shared/product-card/ProductTile";
import styles from "./ProductGridView.module.css";
import type { CSSProperties } from "react";

/** Sayfa gezinmesi için adresler; filtre, arama ve sıralama korunur (filters.ts · pageHref). */
export type PageLinks = {
  /** Gösterilen sayfa, 1'den başlar. */
  page: number;
  /** Önceki sayfanın adresi; 1. sayfada `null`. */
  previousHref: string | null;
  /** Sonraki sayfanın adresi; sonraki sayfa yoksa `null`. */
  nextHref: string | null;
  /** Aynı seçimlerle 1. sayfanın adresi. */
  firstHref: string;
};

const FIRST_PAGE: PageLinks = { page: 1, previousHref: null, nextHref: null, firstHref: "/" };

type Props = {
  result: Result<ShowcasePage>;
  /** Sayfa gezinmesi (AC-3.3.1-01). Verilmezse liste tek sayfa sayılır. */
  pages?: PageLinks;
  /** Filtre seçiliyse boş sonuç "hiç ürün yok" değil "eşleşen yok" demektir (AC-3.4.1-02). */
  filtered?: boolean;
  /** Arama metni varsa boş sonuçta arama mesajı ve sıfırlama bağlantısı çıkar (AC-3.4.2-02). */
  searched?: boolean;
  /** "Aramayı ve Filtreleri Sıfırla" adresi: arama ve filtreler kalkar, sıralama korunur. */
  resetHref?: string;
  /**
   * Ürün kimliğine göre kapak URL'leri (AC-3.3.1-02). Haritada olmayan ya da `null` olan üründe
   * kart nötr yer tutucu çizer. Verilmezse kartlarda kapak alanı yoktur.
   */
  covers?: ReadonlyMap<string, string | null>;
  /** İkonlar (T-156): logo varsa logo, yoksa kapak. Verilmezse ikon kapaktan çizilir. */
  icons?: ReadonlyMap<string, string | null>;
  /** Aramasız, filtresiz ilk sayfa: ilk üç ürün büyük kartla açılır (DESIGN.md · Vitrin kartı). */
  featured?: boolean;
  /** Kategori kodu → görünen ad; satırlar olgunluğa göre küçük bölümlerde, sade (CategoryRows). */
  categoryLabels?: ReadonlyMap<string, string>;
  /** Ürün kimliğine göre son 30 günün görüntülenmesi (T-140); verilmezse göz ikonu çizilmez. */
  views?: ReadonlyMap<string, number> | null;
  /** false: ikonlar geçiş adı taşımaz; vitrinde üstteki raflar aynı ürünlerin adını taşır. */
  morph?: boolean;
};

const FEATURED_COUNT = 3;

export function ProductGridView({
  result,
  pages = FIRST_PAGE,
  filtered = false,
  searched = false,
  resetHref = "/",
  morph = true,
  covers,
  icons,
  featured = false,
  categoryLabels = new Map(),
  views,
}: Props) {
  if (!result.ok) {
    return (
      <div className={layout.stack}>
        <ErrorMessage message={result.error} />
        <div>
          <RetryButton />
        </div>
      </div>
    );
  }
  if (result.data.products.length === 0) {
    // Sonuçların ötesindeki sayfa (ör. ?page=99) 404 değildir: kısa mesaj ve 1. sayfaya bağlantı.
    if (pages.page > 1) {
      return (
        <div className={layout.stack}>
          <p className={layout.muted} role="status">
            Bu sayfada ürün yok.
          </p>
          <div>
            <Link href={pages.firstHref} className={buttonClass({ variant: "text" })}>
              İlk sayfaya dön
            </Link>
          </div>
        </div>
      );
    }
    if (searched) {
      return (
        <div className={layout.stack}>
          <p className={layout.muted} role="status">
            Aramanızla eşleşen ürün bulunamadı
          </p>
          <div>
            <Link href={resetHref} scroll={false} className={buttonClass({ variant: "text" })}>
              Aramayı ve Filtreleri Sıfırla
            </Link>
          </div>
        </div>
      );
    }
    return filtered ? (
      <p className={layout.muted} role="status">
        Seçilen filtrelerle eşleşen ürün bulunamadı.
      </p>
    ) : (
      <p className={layout.muted}>
        <RareText
          text="Henüz yayımlanmış ürün yok."
          rare="tinsinhan buraya henüz uğramadı."
          p={0.1}
        />
      </p>
    );
  }

  const products = result.data.products;
  const tiles =
    featured && products.length > FEATURED_COUNT ? products.slice(0, FEATURED_COUNT) : [];
  const rows = products.slice(tiles.length);
  const cover = (id: string) => (covers ? (covers.get(id) ?? null) : undefined);

  return (
    <div className={styles.root}>
      {tiles.length > 0 ? (
        <WheelStrip className={styles.tiles} aria-label="Öne çıkan ürünler">
          {tiles.map((product, index) => (
            <li key={product.id} style={{ "--i": index } as CSSProperties}>
              <ProductTile
                product={product}
                coverUrl={cover(product.id)}
                iconUrl={icons?.get(product.id)}
                morph={morph}
              />
            </li>
          ))}
        </WheelStrip>
      ) : null}
      <CategoryRows
        products={rows}
        covers={covers}
        icons={icons}
        categoryLabels={categoryLabels}
        views={views}
        morph={morph}
      />
      <Pagination page={pages.page} previousHref={pages.previousHref} nextHref={pages.nextHref} />
    </div>
  );
}
