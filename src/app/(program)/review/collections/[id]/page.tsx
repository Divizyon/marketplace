import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CollectionDetailView } from "@/features/collection/components/CollectionDetailView";
import { SAME_TITLE_PARAM } from "@/features/collection/paths";
import {
  get_collection,
  list_candidates,
  list_collection_items,
  list_source_options,
} from "@/features/collection/queries";
import { ok } from "@/shared/result";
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

  const [contents, sources, candidates] = await Promise.all([
    list_collection_items(collection.data),
    list_source_options(),
    collection.data.kind === "theme" ? list_candidates("") : ok([]),
  ]);
  if (!contents.ok) return <LoadFailed message={contents.error} />;
  if (!sources.ok) return <LoadFailed message={sources.error} />;
  if (!candidates.ok) return <LoadFailed message={candidates.error} />;

  return (
    <CollectionDetailView
      key={collection.data.id}
      collection={collection.data}
      contents={contents.data}
      candidates={candidates.data}
      same_title={(await searchParams)[SAME_TITLE_PARAM] === "1"}
      {...sources.data}
    />
  );
}

function LoadFailed({ message }: { message: string }) {
  return (
    <>
      <h1>Koleksiyon</h1>
      <ErrorMessage message={message} />
    </>
  );
}
