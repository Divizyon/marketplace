import { fail } from "@/shared/result";
import {
  hasActiveFilters,
  pageHref,
  parseShowcaseQuery,
  selectionKey,
  withoutSearchAndFilters,
} from "../filters";
import { ConnectionNotice } from "../safe-navigation";
import { listPublicCoverUrls, listPublishedProducts, listShowcaseFilterOptions } from "../queries";
import { ActiveFilters } from "./ActiveFilters";
import { ProductGridView } from "./ProductGridView";
import { ShowcaseFilters } from "./ShowcaseFilters";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

/**
 * Veri çeken sunucu bileşeni; searchParams okuduğu için sayfada <Suspense> içinde kullanılır
 * (docs/kararlar.md · B-06). Arama, filtre ve sıralama adresten okunur (AC-3.4.1-03, AC-3.4.2-03).
 *
 * Önce sözlükler okunur: adresteki değerler onlarla doğrulanmadan liste sorgusuna gitmez.
 */
export async function ProductGrid({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams;
  const options = await listShowcaseFilterOptions();
  if (!options.ok) {
    return (
      <div className="stack" data-showcase-content>
        <ProductGridView result={fail(options.error)} />
      </div>
    );
  }

  const query = parseShowcaseQuery(raw, options.data);
  const result = await listPublishedProducts(query, options.data.platform);
  const hasNextPage = result.ok && result.data.hasNextPage;
  // Kapaklar sayfadaki ürünler için tek sorguda okunur (AC-3.3.1-02). Okuma hatası listeyi
  // bozmaz: hata sorguda loglanır, kartlar yer tutucuyla çizilir.
  const coverResult = result.ok
    ? await listPublicCoverUrls(result.data.products.map((p) => p.id))
    : null;
  const covers = coverResult?.ok ? coverResult.data : new Map<string, string | null>();
  const pages = {
    page: query.page,
    previousHref: query.page > 1 ? pageHref(query, query.page - 1) : null,
    nextHref: hasNextPage ? pageHref(query, query.page + 1) : null,
    firstHref: pageHref(query, 1),
  };

  return (
    <div className="stack" data-showcase-content>
      <ConnectionNotice />
      {/* Seçimler başka yoldan değişince (etiketten kaldırma, geri tuşu) form yeniden kurulur.
          Anahtarda arama metni yok: yazarken form yeniden kurulup odak kaybolmasın. */}
      <ShowcaseFilters key={selectionKey(query)} options={options.data} query={query} />
      <ActiveFilters options={options.data} query={query} />
      <ProductGridView
        result={result}
        pages={pages}
        filtered={hasActiveFilters(query)}
        searched={query.q !== ""}
        resetHref={withoutSearchAndFilters(query)}
        covers={covers}
      />
    </div>
  );
}
