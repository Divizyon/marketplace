import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { LockedNotice } from "@/features/product-submission/components/LockedNotice";
import { ProductForm } from "@/features/product-submission/components/ProductForm";
import { PublishedProductEditor } from "@/features/product-submission/components/PublishedProductEditor";
import { RejectionNotice } from "@/features/product-submission/components/RejectionNotice";
import { getEditMode } from "@/features/product-submission/edit-rules";
import { isRejected } from "@/features/product-submission/my-products";
import {
  getProductForEdit,
  getProductTechnologies,
  hasLiveEligibleLink,
  listProductFormOptions,
} from "@/features/product-submission/queries";
import { requireProductMember } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

export const metadata: Metadata = { title: "Ürünü düzenle" };

type Params = { params: Promise<{ id: string }> };

const EDIT_TITLE = "Ürünü düzenle";

/** Başlık ürünün durumuna göre değişir (yayındaki ürün: "Yayındaki ürünü güncelle"). */
function titled(title: string, content: ReactNode) {
  return (
    <>
      <h1>{title}</h1>
      {content}
    </>
  );
}

export default function EditProductPage({ params }: Params) {
  return (
    <section className="stack">
      {/* Başlık ürünün durumuna göre değişir; Content içinde. */}
      <Suspense fallback={<p className="muted">Yükleniyor…</p>}>
        <Content params={params} />
      </Suspense>
    </section>
  );
}

async function Content({ params }: Params) {
  const { id } = await params;
  await requireUser(`/products/${id}`);
  // Üyelik kontrolü lib/auth'ta (AC-1.1.2-02); saveDraft kaydederken ayrıca kontrol eder.
  await requireProductMember(id);

  const result = await getProductForEdit(id);
  if (!result.ok) return titled(EDIT_TITLE, <ErrorMessage message={result.error} />);
  if (result.data.kind === "not_found") notFound();

  const { product } = result.data;
  const mode = getEditMode(product.status);
  // Yayındaki ürün: değişiklikler revizyon olarak kaydedilir (T-006 · US-1.1.5).
  if (mode === "revision") {
    return titled("Yayındaki ürünü güncelle", <PublishedProductEditor productId={product.id} />);
  }
  if (mode !== "open") return titled(EDIT_TITLE, <LockedNotice mode={mode} />);

  // Sözlükler, ürünün teknolojileri ve "Yayında" olgunluğu için bağlantı bilgisi birlikte okunur.
  const [options, technologies, links] = await Promise.all([
    listProductFormOptions(),
    getProductTechnologies(id),
    hasLiveEligibleLink(id),
  ]);
  if (!options.ok) return titled(EDIT_TITLE, <ErrorMessage message={options.error} />);
  if (!technologies.ok) return titled(EDIT_TITLE, <ErrorMessage message={technologies.error} />);
  if (!links.ok) return titled(EDIT_TITLE, <ErrorMessage message={links.error} />);

  return (
    <>
      <h1>{EDIT_TITLE}</h1>
      {isRejected(product.status, product.rejection_reason) && product.rejection_reason ? (
        <RejectionNotice reason={product.rejection_reason} fields={product.rejected_fields} />
      ) : null}
      <ProductForm
        options={options.data}
        newProductId={product.id}
        hasLiveEligibleLink={links.data}
        initial={{
          updatedAt: product.updated_at,
          values: {
            name: product.name,
            summary: product.summary,
            description: product.description,
            category: product.category,
            platform: product.platform,
            source: product.source,
            slug: product.slug,
            partner_id: product.partner_id,
            technologies: technologies.data,
            maturity: product.maturity,
            support_email: product.support_email,
          },
        }}
      />
    </>
  );
}
