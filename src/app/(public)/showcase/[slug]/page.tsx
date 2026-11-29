import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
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
      return <ProductDetail product={result.data.product} />;
    case "deleted":
      // AC-1.1.4-04: silinmiş ürün için ayrı ekran (Taslak, İnceleme Bekliyor, Yayından Kaldırıldı → 404)
      return (
        <section className="stack">
          <h1>Ürün bulunamadı</h1>
          <Link href="/">Vitrine dön</Link>
        </section>
      );
    case "not_found":
      notFound();
  }
}
