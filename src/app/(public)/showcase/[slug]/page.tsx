import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductLinks } from "@/features/showcase/components/ProductLinks";
import { ShowcaseProductDetail } from "@/features/showcase/components/ShowcaseProductDetail";
import { getPublicProductBySlug } from "@/features/showcase/queries";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

type Params = { params: Promise<{ slug: string }> };

/**
 * Arşivlendi ürün doğrudan bağlantıyla açılır ama indekslenmez (AC-3.1.1-04).
 * Paylaşım önizlemesinde ürün adı ve özet görünür (AC-3.1.1-03).
 * TODO: önizlemede kapak görseli. İmzalı URL kısa ömürlü olduğu için paylaşılan önizlemede süresi
 * dolabilir; nasıl sunulacağı Tech Lead'e soruldu.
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
    <Suspense fallback={<p className="muted">Yükleniyor…</p>}>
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
        <>
          <ShowcaseProductDetail
            productId={result.data.productId}
            product={result.data.product}
            platform={result.data.platform}
            partnerId={result.data.partnerId}
          />
          <ProductLinks productId={result.data.productId} />
        </>
      );
    case "not_found":
      notFound();
  }
}
