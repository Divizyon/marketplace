"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import layout from "@/shared/ui/layout.module.css";
import {
  DEFAULT_SORT,
  hasActiveFilters,
  pageHref,
  selectionKey,
  withoutSearchAndFilters,
} from "../filters";
import { load_showcase_grid, type ShowcaseGridData } from "../grid-actions";
import { ShowcaseNavigation } from "../safe-navigation";
import { ActiveFilters } from "./ActiveFilters";
import { PRODUCTS_ANCHOR } from "@/shared/ui/category-href";
import { PeriodSections } from "./PeriodSections";
import { ProductGridView } from "./ProductGridView";
import { ShowcaseFilters } from "./ShowcaseFilters";
import { ShowcaseHero } from "./ShowcaseHero";
import styles from "./ProductGridContent.module.css";

type Navigation = { href: string; push: boolean; scroll: boolean };

const ALL_TITLE = "Tüm ürünler";
const CONNECTION_ERROR = "Bağlantı kesildi. Seçiminiz uygulanamadı.";
/** Kategori sayfasının karuselinde en yeni bu kadar ürün döner. */
const CATEGORY_HERO_SIZE = 5;

export function ProductGridContent({
  initial,
  intro,
}: {
  initial: ShowcaseGridData;
  /** Yalnızca aramasız, filtresiz ilk sayfada, listenin üstünde görünür. */
  intro?: ReactNode;
}) {
  const [loaded, set_loaded] = useState<{
    initial: ShowcaseGridData;
    data: ShowcaseGridData;
  } | null>(null);
  const [message, set_message] = useState<string | null>(null);
  const [pending, set_pending] = useState(false);
  const [history_revision, set_history_revision] = useState(0);
  const request = useRef<Navigation | null>(null);
  const failed = useRef<Navigation | null>(null);
  const grid = loaded?.initial === initial ? loaded.data : initial;

  const load = useCallback(
    async (navigation: Navigation) => {
      // Aynı hedefi yeniden denemek de yeni bir istektir; yalnız güncel istek ekranı değiştirir.
      const attempt = { ...navigation };
      request.current = attempt;
      if (failed.current !== navigation) set_message(null);
      failed.current = null;
      set_pending(true);

      function show_error(error: string) {
        failed.current = navigation;
        set_message(error);
      }

      try {
        if (!navigator.onLine) {
          show_error(CONNECTION_ERROR);
          return;
        }
        const url = new URL(navigation.href, window.location.href);
        const response = await load_showcase_grid(url.search);
        if (request.current !== attempt) return;
        if (!response.ok) {
          show_error(response.error);
          return;
        }
        if (!response.data.result.ok) {
          show_error(response.data.result.error);
          return;
        }
        if (navigation.push && window.location.href !== url.href) {
          window.history.pushState(null, "", url);
        }
        set_loaded({ initial, data: response.data });
        set_message(null);
        if (navigation.scroll) window.scrollTo({ top: 0 });
      } catch {
        if (request.current === attempt) show_error(CONNECTION_ERROR);
      } finally {
        if (request.current === attempt) {
          request.current = null;
          set_pending(false);
        }
      }
    },
    [initial],
  );

  const retry = useCallback(() => {
    if (failed.current) void load(failed.current);
  }, [load]);

  useEffect(() => {
    function restore() {
      if (window.location.pathname === "/") {
        set_history_revision((revision) => revision + 1);
        void load({ href: window.location.href, push: false, scroll: false });
      } else {
        request.current = null;
        failed.current = null;
      }
    }
    window.addEventListener("online", retry);
    window.addEventListener("popstate", restore);
    return () => {
      window.removeEventListener("online", retry);
      window.removeEventListener("popstate", restore);
      request.current = null;
      failed.current = null;
    };
  }, [load, retry]);

  const navigate = (href: string, options: { scroll: boolean }) =>
    load({ href, push: true, scroll: options.scroll });

  const { query, options, result, covers, sections } = grid;
  // Adresteki dönem sunucuda atılır (21 Ara kararı); seçimde dönem kalmaz.
  const filtered = hasActiveFilters(query);
  // Bölüm başlığı (DESIGN.md · Filtre, Arama). Öne çıkanlar kriteri belirlenene kadar yok.
  const resultsTitle = query.q
    ? `“${query.q}” için sonuçlar`
    : filtered
      ? "Filtrelenmiş ürünler"
      : ALL_TITLE;
  const show_intro = query.page === 1 && query.q === "" && !filtered;
  // Kategori sayfası (DESIGN.md · Kategori sayfası): tek kategori seçiliyse vitrin gibi açılır.
  const category =
    query.q === "" && query.category.length === 1
      ? options.category?.find((option) => option.value === query.category[0])
      : undefined;
  const categoryLabels = new Map(
    (options.category ?? []).map((option) => [option.value, option.label]),
  );
  // Karusel en yeni ürünlerdir: yalnız ilk sayfada ve "En Yeni" sıralamasında sonuçtan alınır.
  const hero =
    category && query.page === 1 && query.sort === DEFAULT_SORT && result.ok
      ? result.data.products.slice(0, CATEGORY_HERO_SIZE).map((product) => ({
          ...product,
          cover: covers.get(product.id) ?? null,
        }))
      : [];
  const pages = {
    page: query.page,
    previousHref: query.page > 1 ? pageHref(query, query.page - 1) : null,
    nextHref: result.ok && result.data.hasNextPage ? pageHref(query, query.page + 1) : null,
    firstHref: pageHref(query, 1),
  };

  return (
    <>
      {show_intro ? intro : null}
      <section
        id={PRODUCTS_ANCHOR}
        aria-labelledby="showcase-results-title"
        className={styles.section}
        data-showcase-content
      >
        <div className={styles.head}>
          {/* "Tüm ürünler" başlığı yalnız ekran okuyucu içindir; arama ve filtre başlığı görünür. */}
          <h2
            id="showcase-results-title"
            className={
              category
                ? `${styles.title} ${styles.category_title}`
                : resultsTitle === ALL_TITLE
                  ? "visually_hidden"
                  : styles.title
            }
          >
            {category ? category.label : resultsTitle}
          </h2>
        </div>
        {hero.length > 0 ? <ShowcaseHero key={category?.value} products={hero} /> : null}
        <ShowcaseNavigation.Provider value={navigate}>
          {message && (
            <div className={layout.stack}>
              <ErrorMessage message={message} />
              <div>
                <Button variant="secondary" disabled={pending} onClick={retry}>
                  {pending ? "Yükleniyor…" : "Yeniden Dene"}
                </Button>
              </div>
            </div>
          )}
          {/* Kategori sayfasında filtre satırı yoktur; kategoriler kenar çubuğundan seçilir. */}
          {category ? null : (
            <>
              <ShowcaseFilters
                key={history_revision + ":" + selectionKey(query)}
                options={options}
                query={query}
                searchOnly
              />
              <ActiveFilters options={options} query={query} />
            </>
          )}
          {/* Ana liste dönem bölümleridir (21 Ara kararı); boş sonuç ve hata sayfalı listeyle aynı çizilir. */}
          {sections && result.ok && sections.items.length > 0 ? (
            <PeriodSections
              initial={sections}
              covers={covers}
              views={grid.views}
              categoryLabels={categoryLabels}
              morph={!show_intro}
            />
          ) : (
            (result.ok || !message) && (
              <ProductGridView
                result={result}
                pages={pages}
                filtered={hasActiveFilters(query)}
                searched={query.q !== ""}
                resetHref={withoutSearchAndFilters(query)}
                morph={!show_intro}
                covers={covers}
                categoryLabels={categoryLabels}
                views={grid.views}
              />
            )
          )}
        </ShowcaseNavigation.Provider>
      </section>
    </>
  );
}
