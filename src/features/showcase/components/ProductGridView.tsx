import type { Result } from "@/shared/result";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { buttonClass } from "@/shared/ui/Button";
import layout from "@/shared/ui/layout.module.css";
import { SafeLink as Link } from "../safe-navigation";
import type { ShowcasePeriod } from "../periods";
import type { ShowcasePage } from "../types";
import { Pagination } from "./Pagination";
import { ProductCard } from "./ProductCard";
import { RetryButton } from "./RetryButton";
import styles from "./ProductGridView.module.css";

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
  /** Ürün kimliğine göre dönem (AC-6.3.3-01). Haritada olmayan üründe dönem etiketi çizilmez. */
  periods?: ReadonlyMap<string, ShowcasePeriod>;
};

export function ProductGridView({
  result,
  pages = FIRST_PAGE,
  filtered = false,
  searched = false,
  resetHref = "/",
  covers,
  periods,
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
      <p className={layout.muted}>Henüz yayımlanmış ürün yok.</p>
    );
  }

  return (
    <div className={layout.stack}>
      <ul className={styles.grid}>
        {result.data.products.map((product) => (
          <li key={product.id}>
            <ProductCard
              product={product}
              coverUrl={covers ? (covers.get(product.id) ?? null) : undefined}
              period={periods?.get(product.id)}
            />
          </li>
        ))}
      </ul>
      <Pagination page={pages.page} previousHref={pages.previousHref} nextHref={pages.nextHref} />
    </div>
  );
}
