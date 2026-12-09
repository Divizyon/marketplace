import { fail } from "@/shared/result";
import { hasActiveFilters, parseShowcaseQuery, showcaseHref } from "../filters";
import { listPublishedProducts, listShowcaseFilterOptions } from "../queries";
import { ActiveFilters } from "./ActiveFilters";
import { ProductGridView } from "./ProductGridView";
import { ShowcaseFilters } from "./ShowcaseFilters";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

/**
 * Veri çeken sunucu bileşeni; searchParams okuduğu için sayfada <Suspense> içinde kullanılır
 * (docs/kararlar.md · B-06). Filtre ve sıralama adresten okunur (AC-3.4.1-03).
 *
 * Önce sözlükler okunur: adresteki değerler onlarla doğrulanmadan liste sorgusuna gitmez.
 * TODO: arama (T-032, `q` parametresi).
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
  const result = await listPublishedProducts(query);

  return (
    <div className="stack" data-showcase-content>
      {/* Adres değişince (etiketten kaldırma, geri tuşu) form yeni seçimlerle yeniden kurulur. */}
      <ShowcaseFilters key={showcaseHref(query)} options={options.data} query={query} />
      <ActiveFilters options={options.data} query={query} />
      <ProductGridView result={result} filtered={hasActiveFilters(query)} />
    </div>
  );
}
