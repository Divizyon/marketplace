import badge from "@/shared/ui/badge.module.css";
import { Notice } from "@/shared/ui/Notice";
import ui from "@/shared/ui/layout.module.css";
import {
  COLLECTION_KIND_LABELS,
  COLLECTION_STATUS_LABELS,
  type CollectionContents,
  type CollectionDetail,
  type CollectionProduct,
  type SourceOption,
} from "../types";
import { SAME_TITLE_SAVED_WARNING } from "../warnings";
import { CollectionAutomaticProducts } from "./CollectionAutomaticProducts";
import { CollectionForm } from "./CollectionForm";
import { CollectionProductsEditor } from "./CollectionProductsEditor";

type Props = {
  collection: CollectionDetail;
  contents: CollectionContents;
  /** Eklenebilir ürünler; yalnız Tema'da dolu. */
  candidates: readonly CollectionProduct[];
  sprints: readonly SourceOption[];
  periods: readonly SourceOption[];
  /** Oluşturmadan sonra gelen aynı başlık uyarısı (AC-8.1.1-04). */
  same_title: boolean;
};

/**
 * Koleksiyon düzenleme ekranı (T-125 · US-8.1.1). Tema'da ürünler elle yönetilir; Sprint ve
 * Dönem'de liste salt okunurdur ve okuma anında hesaplanır (AC-8.1.1-02). Akıllı'nın kuralı T-126'da.
 * Hikâye formda, küratör notu ürün satırındadır (T-127 · US-8.1.3).
 */
export function CollectionDetailView({
  collection,
  contents,
  candidates,
  sprints,
  periods,
  same_title,
}: Props) {
  return (
    <>
      <header className={ui.stack}>
        <h1>{collection.title}</h1>
        <ul className={badge.badges}>
          <li className={badge.badge}>Tür: {COLLECTION_KIND_LABELS[collection.kind]}</li>
          <li className={badge.badge}>Durum: {COLLECTION_STATUS_LABELS[collection.status]}</li>
        </ul>
        {same_title ? <Notice tone="info" role="status" title={SAME_TITLE_SAVED_WARNING} /> : null}
      </header>

      <section className={ui.stack} aria-labelledby="collection-info-title">
        <h2 id="collection-info-title">Koleksiyon bilgileri</h2>
        <CollectionForm
          mode="edit"
          collection_id={collection.id}
          updated_at={collection.updated_at}
          initial_values={{
            title: collection.title,
            description: collection.description ?? "",
            story_markdown: collection.story_markdown ?? "",
            kind: collection.kind,
            sprint_id: collection.sprint_id?.toString() ?? "",
            period_id: collection.period_id ?? "",
          }}
          sprints={sprints}
          periods={periods}
        />
      </section>

      {collection.kind === "theme" ? (
        <CollectionProductsEditor
          collection_id={collection.id}
          initial_contents={contents}
          candidates={candidates}
        />
      ) : (
        <AutomaticProducts
          collection_id={collection.id}
          kind={collection.kind}
          contents={contents}
        />
      )}
    </>
  );
}

function AutomaticProducts({
  collection_id,
  kind,
  contents,
}: {
  collection_id: string;
  kind: "sprint" | "period" | "smart";
  contents: CollectionContents;
}) {
  if (kind === "smart") {
    return (
      <section className={ui.stack} aria-labelledby="collection-products-title">
        <h2 id="collection-products-title">Ürünler</h2>
        <Notice
          tone="info"
          title="Akıllı koleksiyonun kuralı henüz buradan tanımlanamıyor. Koleksiyon taslak olarak duruyor."
        />
      </section>
    );
  }
  return (
    <section className={ui.stack} aria-labelledby="collection-products-title">
      <h2 id="collection-products-title">Ürünler ({contents.items.length})</h2>
      <p className={ui.muted}>
        Ürünler kendiliğinden belirlenir; sonradan yayımlananlar da eklenir.
      </p>
      <CollectionAutomaticProducts
        collection_id={collection_id}
        items={contents.items}
        empty_text={
          kind === "sprint" ? "Bu sprintte yayında ürün yok." : "Bu dönemde yayında ürün yok."
        }
      />
    </section>
  );
}
