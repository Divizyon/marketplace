import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductLinks } from "@/features/showcase/components/ProductLinks";
import { getPublicProductBySlug } from "@/features/showcase/queries";
import { ProductDetail } from "@/shared/product-detail/ProductDetail";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

type Params = { params: Promise<{ slug: string }> };

// TODO: generateMetadata → sosyal medya önizlemesi (AC-3.1.1-03), arşivde noindex (AC-3.1.1-04).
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
          <ProductDetail product={result.data.product} />
          <ProductLinks productId={result.data.productId} />
        </>
      );
    case "not_found":
      notFound();
  }
}
