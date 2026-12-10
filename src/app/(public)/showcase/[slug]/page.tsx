import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ShowcaseProductDetail } from "@/features/showcase/components/ShowcaseProductDetail";
import { getPublicProductBySlug } from "@/features/showcase/queries";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import layout from "@/shared/ui/layout.module.css";

type Params = { params: Promise<{ slug: string }> };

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

export default function ProductPage({ params }: Params) {
  return (
    <Suspense
      fallback={
        <p className={layout.muted} role="status" aria-busy="true">
          Yükleniyor…
        </p>
      }
    >
      <ProductContent params={params} />
    </Suspense>
  );
}

async function ProductContent({ params }: Params) {
  const { slug } = await params;
  const result = await getPublicProductBySlug(slug);

  if (!result.ok) return <ErrorMessage message={result.error} />;
  switch (result.data.kind) {
    case "found":
      return (
        <ShowcaseProductDetail
          productId={result.data.productId}
          product={result.data.product}
          platform={result.data.platform}
          partnerId={result.data.partnerId}
          videoUrl={result.data.videoUrl}
          supportEmail={result.data.supportEmail}
        />
      );
    case "not_found":
      notFound();
  }
}
