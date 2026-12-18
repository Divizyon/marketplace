import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { visit_channel } from "@/features/collection/access-channel";
import { CollectionVisitTracker } from "@/features/collection/components/CollectionVisitTracker";
import { CollectionShare } from "@/features/collection/components/CollectionShare";
import { PublicCollectionView } from "@/features/collection/components/PublicCollectionView";
import {
  get_public_collection,
  get_public_collection_page,
  get_public_collection_summary,
} from "@/features/collection/public-queries";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

/** Botlar metadata'yı akış olmadan <head>'de alır. Paylaşım görseli T-131'dedir. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const result = await get_public_collection(slug);
  if (!result.ok) return {};
  if (!result.data) return { title: "Koleksiyon bulunamadı", robots: { index: false } };
  const { title } = result.data;
  const description = result.data.description ?? undefined;
  return { title, description, openGraph: { title, description, type: "website" } };
}

/** Ziyaretçiye açık koleksiyon sayfası (US-8.2.1). Oturum gerekmez; veri istek anında okunur. */
export default function CollectionPage(props: PageProps) {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <CollectionContent {...props} />
    </Suspense>
  );
}

async function CollectionContent({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const collection = await get_public_collection(slug);
  if (!collection.ok) return <ErrorMessage message={collection.error} />;
  if (!collection.data) notFound();
  const query = await searchParams;
  const { id, kind, title, allow_embed } = collection.data;
  const [page, summary] = await Promise.all([
    get_public_collection_page(id, query),
    kind === "sprint" || kind === "period" ? get_public_collection_summary(id) : null,
  ]);
  if (!page.ok) return <ErrorMessage message={page.error} />;
  return (
    <CollectionVisitTracker
      collection_id={id}
      channel={visit_channel(query.via)}
      products={page.data.products}
    >
      <PublicCollectionView
        collection={collection.data}
        page={page.data}
        summary={summary}
        share={
          <CollectionShare slug={collection.data.slug} title={title} allow_embed={allow_embed} />
        }
      />
    </CollectionVisitTracker>
  );
}
