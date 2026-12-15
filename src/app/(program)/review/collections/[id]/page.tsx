import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ComponentProps } from "react";
import { CollectionDetailView } from "@/features/collection/components/CollectionDetailView";
import { SAME_TITLE_PARAM } from "@/features/collection/paths";
import {
  get_collection,
  get_rule,
  list_candidates,
  list_collection_items,
  list_smart_contents,
  list_source_options,
} from "@/features/collection/queries";
import { list_rule_options } from "@/features/collection/smart-queries";
import { to_rule_values } from "@/features/collection/smart-rules";
import { ok, type Result } from "@/shared/result";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Koleksiyon", robots: { index: false } };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

/** Koleksiyon düzenleme (T-125 · US-8.1.1). Program Ekibi kontrolü review/layout.tsx'te ve sorguda. */
export default function CollectionPage({ params, searchParams }: Props) {
  return (
    <section className={ui.stack_loose}>
      <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Content({ params, searchParams }: Props) {
  await connection();
  const { id } = await params;
  const collection = await get_collection(id);
  if (!collection.ok) return <LoadFailed message={collection.error} />;
  if (!collection.data) notFound();

  const { kind } = collection.data;
  const [contents, sources, candidates, smart] = await Promise.all([
    kind === "smart" ? ok({ items: [], hidden_count: 0 }) : list_collection_items(collection.data),
    list_source_options(),
    kind === "theme" || kind === "smart" ? list_candidates("") : ok([]),
    kind === "smart" ? read_smart(collection.data.id) : ok(undefined),
  ]);
  if (!contents.ok) return <LoadFailed message={contents.error} />;
  if (!sources.ok) return <LoadFailed message={sources.error} />;
  if (!candidates.ok) return <LoadFailed message={candidates.error} />;
  if (!smart.ok) return <LoadFailed message={smart.error} />;

  return (
    <CollectionDetailView
      key={collection.data.id}
      collection={collection.data}
      contents={contents.data}
      smart={smart.data}
      candidates={candidates.data}
      same_title={(await searchParams)[SAME_TITLE_PARAM] === "1"}
      {...sources.data}
    />
  );
}

/** Akıllı koleksiyonun kuralı, filtre seçenekleri ve ürünleri (T-126). */
async function read_smart(
  id: string,
): Promise<Result<NonNullable<ComponentProps<typeof CollectionDetailView>["smart"]>>> {
  const [rule, options, contents] = await Promise.all([
    get_rule(id),
    list_rule_options(),
    list_smart_contents(id),
  ]);
  if (!rule.ok) return rule;
  if (!options.ok) return options;
  if (!contents.ok) return contents;
  return ok({
    rule: rule.data && to_rule_values(rule.data),
    options: options.data,
    contents: contents.data,
  });
}

function LoadFailed({ message }: { message: string }) {
  return (
    <>
      <h1>Koleksiyon</h1>
      <ErrorMessage message={message} />
    </>
  );
}
