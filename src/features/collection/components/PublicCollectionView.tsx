import type { ReactNode } from "react";
import { MarkdownDescription } from "@/shared/product-detail/MarkdownDescription";
import { Breadcrumb } from "@/shared/ui/Breadcrumb";
import { has_filters } from "../public-filters";
import type { PublicCollection, PublicCollectionPage } from "../public-types";
import { CollectionCover } from "./CollectionCard";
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
 * Ziyaretçinin koleksiyon sayfası (T-129 · US-8.2.1). Saf bileşen: veri çekmez. Baş bir hikâye
 * kapağıdır: kapak (yoksa koleksiyonun tonunda baş harf) ve üstünde başlık. Renk teması seçildiyse
 * giriş bölümü (baş ve hikâye) o temayla çizilir (AC-8.2.1-01).
 */
export function PublicCollectionView({ collection, page, share, summary }: Props) {
  const { query, options, matched, total } = page;
  const narrowed = query.q !== "" || has_filters(query);

  return (
    <div className={styles.page}>
      <div
        className={
          collection.color_theme
            ? `${styles.intro} ${theme.surface} ${theme[collection.color_theme]}`
            : styles.intro
        }
      >
        <header className={styles.header}>
          <Breadcrumb items={[{ label: "Vitrin", href: "/" }, { label: collection.title }]} />
          <div className={styles.hero}>
            <CollectionCover
              title={collection.title}
              url={collection.cover_url}
              className={styles.cover}
            />
            <span className={styles.shade} aria-hidden />
            <div className={styles.hero_text}>
              <h1 className={styles.title}>{collection.title}</h1>
              <p className={styles.count}>{`${total} ürün`}</p>
            </div>
          </div>
          {collection.description || share ? (
            <div className={styles.byline}>
              {collection.description ? (
                <p className={styles.lead}>{collection.description}</p>
              ) : null}
              {share ? <div className={styles.share}>{share}</div> : null}
            </div>
          ) : null}
        </header>

        {collection.story_markdown?.trim() ? (
          <section aria-labelledby="collection-story-title" className={styles.story}>
            <h2 id="collection-story-title">Hikâye</h2>
            <div className={styles.story_text}>
              <MarkdownDescription source={collection.story_markdown} />
            </div>
          </section>
        ) : null}
      </div>

      {summary ? <CollectionSummary summary={summary} /> : null}

      <section aria-labelledby="collection-products-title" className={styles.products}>
        <h2 id="collection-products-title">Ürünler</h2>
        {total > 0 ? (
          <PublicCollectionFilters slug={collection.slug} options={options} query={query} />
        ) : null}
        {narrowed && matched > 0 ? (
          <p className={styles.found} role="status">
            {`${matched} ürün bulundu`}
          </p>
        ) : null}
        <PublicCollectionGrid slug={collection.slug} page={page} />
      </section>
    </div>
  );
}
