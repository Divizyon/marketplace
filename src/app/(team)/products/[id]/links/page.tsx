import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LockedNotice } from "@/features/product-submission/components/LockedNotice";
import { ProductLinksForm } from "@/features/product-submission/components/ProductLinksForm";
import { PublishedProductLinks } from "@/features/product-submission/components/PublishedProductLinks";
import { getEditMode } from "@/features/product-submission/edit-rules";
import {
  getProductLinksForEdit,
  listLinkTypeOptions,
} from "@/features/product-submission/links-queries";
import { isProductMember, PRODUCT_MEMBERSHIP_REQUIRED } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

export const metadata: Metadata = { title: "Bağlantılar ve tanıtım videosu" };

type Params = { params: Promise<{ id: string }> };

export default function ProductLinksPage({ params }: Params) {
  return (
    <section className="stack">
      <h1>Bağlantılar ve tanıtım videosu</h1>
      <Suspense fallback={<p className="muted">Yükleniyor…</p>}>
        <Content params={params} />
      </Suspense>
    </section>
  );
}

async function Content({ params }: Params) {
  const { id } = await params;
  await requireUser(`/products/${id}/links`);
  if (!(await isProductMember(id))) {
    return <ErrorMessage message={PRODUCT_MEMBERSHIP_REQUIRED} />;
  }

  const [result, options] = await Promise.all([getProductLinksForEdit(id), listLinkTypeOptions()]);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  if (result.data.kind === "not_found") notFound();
  if (!options.ok) return <ErrorMessage message={options.error} />;

  // Düzenleme ekranıyla aynı durum kuralı: yayındaki ürünün bağlantıları revizyon akışıyla (AC-1.2.2-06).
  const mode = getEditMode(result.data.status);
  const { product, links } = result.data.data;
  if (mode === "revision") {
    return (
      <PublishedProductLinks productId={product.id} options={options.data} liveLinks={links} />
    );
  }
  if (mode !== "open") return <LockedNotice mode={mode} />;

  return (
    <ProductLinksForm
      productId={product.id}
      updatedAt={product.updated_at}
      options={options.data}
      links={links}
      videoUrl={product.video_url}
    />
  );
}
