import { istanbulToday } from "@/shared/sprints/types";
import badge from "@/shared/ui/badge.module.css";
import { Notice } from "@/shared/ui/Notice";
import ui from "@/shared/ui/layout.module.css";
import type { ReactNode } from "react";
import type { RuleOptions, RuleValues, SmartContents } from "../smart-rules";
import {
  COLLECTION_KIND_LABELS,
  COLLECTION_STATUS_LABELS,
  type CollectionContents,
  type CollectionDetail,
  type CollectionProduct,
  type SourceOption,
} from "../types";
import { COVER_FAILED_WARNING, SAME_TITLE_SAVED_WARNING } from "../warnings";
import { CollectionAutomaticProducts } from "./CollectionAutomaticProducts";
import { CollectionCoverField } from "./CollectionCoverField";
import { CollectionEmbedPermission } from "./CollectionEmbedPermission";
import { CollectionForm } from "./CollectionForm";
import { CollectionPublicationBadges } from "./CollectionList";
import { CollectionProductsEditor } from "./CollectionProductsEditor";
import { CollectionStatusActions } from "./CollectionStatusActions";
import { CollectionVersionProvider } from "./CollectionVersion";
import { SmartProductsEditor } from "./SmartProductsEditor";

type Props = {
  collection: CollectionDetail;
  contents: CollectionContents;
  /** Yalnız Akıllı'da (T-126): kayıtlı kural, filtre seçenekleri ve sabit/hariç bilgisiyle ürünler. */
  smart?: { rule: RuleValues | null; options: RuleOptions; contents: SmartContents };
  /** Eklenebilir ürünler; yalnız Tema ve Akıllı'da dolu. */
  candidates: readonly CollectionProduct[];
  sprints: readonly SourceOption[];
  periods: readonly SourceOption[];
  /** Oluşturmadan sonra gelen aynı başlık uyarısı (AC-8.1.1-04). */
  same_title: boolean;
  /** Kapakla oluşturuldu ama kapak yüklenemedi (AC-8.1.1-01). */
  cover_failed?: boolean;
  /** "İstatistikler" bölümü (T-132); kendi okuması olduğu için sayfadan verilir. */
  stats?: ReactNode;
};

/**
 * Koleksiyon düzenleme ekranı (T-125 · US-8.1.1). Tema'da ürünler elle yönetilir; Sprint ve
 * Dönem'de liste salt okunurdur ve okuma anında hesaplanır (AC-8.1.1-02). Akıllı'da ürünleri kural
 * belirler (T-126 · US-8.1.2). Hikâye formda, küratör notu ürün satırındadır (T-127 · US-8.1.3).
 */
export function CollectionDetailView({
  collection,
  contents,
  smart,
  candidates,
  sprints,
  periods,
  same_title,
  cover_failed = false,
  stats,
}: Props) {
  const today = istanbulToday();
  return (
    <CollectionVersionProvider updated_at={collection.updated_at}>
      <header className={ui.stack}>
        <h1>{collection.title}</h1>
        <ul className={badge.badges}>
          <li className={badge.badge}>Tür: {COLLECTION_KIND_LABELS[collection.kind]}</li>
          <li className={badge.badge}>Durum: {COLLECTION_STATUS_LABELS[collection.status]}</li>
          <CollectionPublicationBadges collection={collection} today={today} />
        </ul>
        {same_title ? <Notice tone="info" role="status" title={SAME_TITLE_SAVED_WARNING} /> : null}
        {cover_failed ? <Notice tone="error" title={COVER_FAILED_WARNING} /> : null}
        <CollectionStatusActions
          collection={collection}
          product_count={(smart?.contents ?? contents).items.length}
          rule_match_count={smart?.contents.match_count}
          today={today}
        />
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
            color_theme: collection.color_theme ?? "",
            area: collection.area ?? "",
            kind: collection.kind,
            sprint_id: collection.sprint_id?.toString() ?? "",
            period_id: collection.period_id ?? "",
          }}
          sprints={sprints}
          periods={periods}
        />
      </section>

      <CollectionCoverField
        collection_id={collection.id}
        updated_at={collection.updated_at}
        initial_cover={collection.cover}
      />

      {collection.kind === "theme" ? (
        <CollectionProductsEditor
          collection_id={collection.id}
          initial_contents={contents}
          candidates={candidates}
        />
      ) : collection.kind === "smart" ? (
        smart ? (
          <SmartProductsEditor
            collection_id={collection.id}
            initial_rule={smart.rule}
            options={smart.options}
            initial_contents={smart.contents}
            candidates={candidates}
          />
        ) : null
      ) : (
        <AutomaticProducts
          collection_id={collection.id}
          kind={collection.kind}
          contents={contents}
        />
      )}

      <CollectionEmbedPermission
        collection_id={collection.id}
        updated_at={collection.updated_at}
        initial_allow_embed={collection.allow_embed}
      />

      {stats}
    </CollectionVersionProvider>
  );
}

function AutomaticProducts({
  collection_id,
  kind,
  contents,
}: {
  collection_id: string;
  kind: "sprint" | "period";
  contents: CollectionContents;
}) {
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
