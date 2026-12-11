import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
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
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import layout from "@/shared/ui/layout.module.css";

const TITLE = "Bağlantılar ve tanıtım videosu";

type Params = { params: Promise<{ id: string }> };

// generateMetadata ile Content aynı istekte aynı sonucu paylaşır; sorgular bir kez çalışır.
const loadUser = cache(requireUser);
const loadMembership = cache(isProductMember);
const loadLinks = cache(getProductLinksForEdit);

/**
 * Ürün bulunamazsa notFound() başlık gönderilmeden burada da çağrılır; yoksa 404'te sekme başlığı
 * sayfanın adıyla kalır (T-005 · TS-F1.1-051). Kontrol sırası Content ile aynıdır.
 */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  await loadUser(`/products/${id}/links`);
  if (!(await loadMembership(id))) return { title: TITLE };
  const result = await loadLinks(id);
  if (result.ok && result.data.kind === "not_found") notFound();
  return { title: TITLE };
}

export default function ProductLinksPage({ params }: Params) {
  return (
    <section className={layout.stack_loose}>
      <h1>{TITLE}</h1>
      <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
        <Content params={params} />
      </Suspense>
    </section>
  );
}

async function Content({ params }: Params) {
  const { id } = await params;
  await loadUser(`/products/${id}/links`);
  if (!(await loadMembership(id))) {
    return <ErrorMessage message={PRODUCT_MEMBERSHIP_REQUIRED} />;
  }

  const [result, options] = await Promise.all([loadLinks(id), listLinkTypeOptions()]);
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
