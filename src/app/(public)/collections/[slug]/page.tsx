import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CollectionShare } from "@/features/collection/components/CollectionShare";
import { PublicCollectionView } from "@/features/collection/components/PublicCollectionView";
import {
  get_public_collection,
  get_public_collection_page,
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
  const page = await get_public_collection_page(collection.data.id, await searchParams);
  if (!page.ok) return <ErrorMessage message={page.error} />;
  const { title, allow_embed } = collection.data;
  return (
    <PublicCollectionView
      collection={collection.data}
      page={page.data}
      share={
        <CollectionShare slug={collection.data.slug} title={title} allow_embed={allow_embed} />
      }
    />
  );
}
