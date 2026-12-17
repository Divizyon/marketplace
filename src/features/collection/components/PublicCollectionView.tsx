import type { ReactNode } from "react";
import { MarkdownDescription } from "@/shared/product-detail/MarkdownDescription";
import { Breadcrumb } from "@/shared/ui/Breadcrumb";
import layout from "@/shared/ui/layout.module.css";
import { has_filters } from "../public-filters";
import type { PublicCollection, PublicCollectionPage } from "../public-types";
import { CollectionSummary, type CollectionSummaryData } from "./CollectionSummary";
import theme from "./CollectionTheme.module.css";
import { PublicCollectionFilters } from "./PublicCollectionFilters";
import { PublicCollectionGrid } from "./PublicCollectionGrid";
import styles from "./PublicCollectionView.module.css";

type Props = {
  collection: PublicCollection;
  page: PublicCollectionPage;
  /** "Paylaş" (T-131); istek adresini okuduğu için sayfadan verilir. */
  share?: ReactNode;
  /** Yalnız Sprint ve Dönem'de (T-132 · AC-8.2.4-01). */
  summary?: CollectionSummaryData | null;
};

/**
 * Ziyaretçinin koleksiyon sayfası (T-129 · US-8.2.1). Saf bileşen: veri çekmez. Renk teması
 * seçildiyse giriş bölümü o temayla çizilir. Kapak varsa başlığın üstünde gösterilir (AC-8.2.1-01).
 */
export function PublicCollectionView({ collection, page, share, summary }: Props) {
  const { query, options, matched, total } = page;
  const narrowed = query.q !== "" || has_filters(query);

  return (
    <div className={layout.stack_loose}>
      <div
        className={
          collection.color_theme
            ? `${layout.stack_loose} ${theme.surface} ${theme[collection.color_theme]}`
            : layout.stack_loose
        }
      >
        <header className={layout.stack}>
          <Breadcrumb items={[{ label: "Vitrin", href: "/" }, { label: collection.title }]} />
          {collection.cover_url ? (
            // İmzalı adres kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={collection.cover_url} alt="" className={styles.cover} />
          ) : null}
          <h1>{collection.title}</h1>
          {collection.description ? <p className={layout.lead}>{collection.description}</p> : null}
          <p className={layout.muted}>{`${total} ürün`}</p>
          {share}
        </header>

        {collection.story_markdown?.trim() ? (
          <section aria-labelledby="collection-story-title" className={layout.stack}>
            <h2 id="collection-story-title">Hikâye</h2>
            <MarkdownDescription source={collection.story_markdown} />
          </section>
        ) : null}
      </div>

      {summary ? <CollectionSummary summary={summary} /> : null}

      <section aria-labelledby="collection-products-title" className={layout.stack}>
        <h2 id="collection-products-title">Ürünler</h2>
        {total > 0 ? (
          <PublicCollectionFilters slug={collection.slug} options={options} query={query} />
        ) : null}
        {narrowed && matched > 0 ? (
          <p className={layout.muted} role="status">
            {`${matched} ürün bulundu`}
          </p>
        ) : null}
        <PublicCollectionGrid slug={collection.slug} page={page} />
      </section>
    </div>
  );
}
