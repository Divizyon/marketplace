import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DeleteProductDialog } from "@/features/product-submission/components/DeleteProductDialog";
import { LockedNotice } from "@/features/product-submission/components/LockedNotice";
import { ProductForm } from "@/features/product-submission/components/ProductForm";
import { RejectionNotice } from "@/features/product-submission/components/RejectionNotice";
import { deleteDraftProduct } from "@/features/product-submission/delete-actions";
import { getEditMode } from "@/features/product-submission/edit-rules";
import { isRejected } from "@/features/product-submission/my-products";
import {
  getIsOwner,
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

export default function EditProductPage({ params }: Params) {
  return (
    <section className="stack">
      <h1>Ürünü düzenle</h1>
      <Suspense fallback={<p className="muted">Yükleniyor…</p>}>
        <Content params={params} />
      </Suspense>
    </section>
  );
}

async function Content({ params }: Params) {
  const { id } = await params;
  const user = await requireUser(`/products/${id}`);
  // Üyelik kontrolü lib/auth'ta (AC-1.1.2-02); saveDraft kaydederken ayrıca kontrol eder.
  await requireProductMember(id);

  const result = await getProductForEdit(id);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  if (result.data.kind === "not_found") notFound();

  const { product } = result.data;
  const mode = getEditMode(product.status);
  if (mode !== "open") return <LockedNotice mode={mode} />;

  // Sözlükler, ürünün teknolojileri, "Yayında" olgunluğu için bağlantı bilgisi ve "Sil" düğmesinin
  // görünürlüğü için sahiplik birlikte okunur.
  const [options, technologies, links, owner] = await Promise.all([
    listProductFormOptions(),
    getProductTechnologies(id),
    hasLiveEligibleLink(id),
    getIsOwner(id, user.id),
  ]);
  if (!options.ok) return <ErrorMessage message={options.error} />;
  if (!technologies.ok) return <ErrorMessage message={technologies.error} />;
  if (!links.ok) return <ErrorMessage message={links.error} />;
  if (!owner.ok) return <ErrorMessage message={owner.error} />;

  return (
    <>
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
      {/* Silme, sayfa yüklendiğindeki sürümle koşullu yapılır (AC-1.1.4-01/02). */}
      <DeleteProductDialog
        productName={product.name}
        status={product.status}
        isOwner={owner.data}
        action={deleteDraftProduct.bind(null, product.id, product.updated_at)}
      />
    </>
  );
}
