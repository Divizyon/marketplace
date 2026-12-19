import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  ProductCollectionTags,
  RelatedCollectionProducts,
} from "@/features/collection/components/ProductCollections";
import {
  SelectionProductNotFound,
  SelectionReturnLink,
} from "@/features/selection/components/SelectionReturnLink";
import { get_return_selection } from "@/features/selection/queries";
import { ShowcaseProductDetail } from "@/features/showcase/components/ShowcaseProductDetail";
import { getPublicProductBySlug } from "@/features/showcase/queries";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { isSignedIn } from "@/app/_components/session";

type Params = { params: Promise<{ slug: string }> };
type PageProps = Params & { searchParams: Promise<{ selection?: string | string[] }> };

/**
 * Arşivlendi ürün doğrudan bağlantıyla açılır ama indekslenmez (AC-3.1.1-04).
 * Paylaşım önizlemesinde ürün adı ve özet görünür (AC-3.1.1-03); kapak görselini aynı klasördeki
 * `opengraph-image.tsx` sabit bir adresle verir, Next.js `og:image`'i oradan ekler.
 * Sorgu sayfayla paylaşılır (`cache`, queries.ts). Botlar metadata'yı akış olmadan <head>'de alır.
 */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const result = await getPublicProductBySlug(slug);
  if (!result.ok || result.data.kind !== "found") return {};

  const { name, summary, isArchived } = result.data.product;
  return {
    title: name,
    description: summary,
    openGraph: { title: name, description: summary, type: "website" },
    ...(isArchived ? { robots: { index: false } } : {}),
  };
}

export default function ProductPage({ params, searchParams }: PageProps) {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <ProductContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/**
 * `?selection=<seçki id>`: kısa bağlantı ya da QR'dan gelen ziyaretçi (US-4.3.1). Yalnızca Yayında
 * seçkide "<başlık> seçkisine dön" eklenir; ürün içeriği değişmez. Paylaşılan adres parametreyi
 * taşımaz (CopyLinkButton yalnızca origin + pathname kopyalar).
 */
async function ProductContent({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const { selection: selection_id } = await searchParams;
  const [result, selection, signedIn] = await Promise.all([
    getPublicProductBySlug(slug),
    typeof selection_id === "string" ? get_return_selection(selection_id) : null,
    isSignedIn(),
  ]);

  if (!result.ok) return <ErrorMessage message={result.error} />;
  switch (result.data.kind) {
    case "found":
      return (
        <>
          {selection ? <SelectionReturnLink selection={selection} /> : null}
          <ShowcaseProductDetail
            productId={result.data.productId}
            slug={slug}
            product={result.data.product}
            platforms={result.data.platforms}
            partnerId={result.data.partnerId}
            videoUrl={result.data.videoUrl}
            supportEmail={result.data.supportEmail}
            signedIn={signedIn}
            tags={
              <Suspense fallback={null}>
                <ProductCollectionTags product_id={result.data.productId} />
              </Suspense>
            }
            related={
              <Suspense fallback={null}>
                <RelatedCollectionProducts product_id={result.data.productId} />
              </Suspense>
            }
          />
        </>
      );
    case "not_found":
      if (selection) return <SelectionProductNotFound selection={selection} />;
      notFound();
  }
}
