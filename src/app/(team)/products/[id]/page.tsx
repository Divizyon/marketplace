import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { LockedNotice } from "@/features/product-submission/components/LockedNotice";
import { ProductEditPanel } from "@/features/product-submission/components/ProductEditPanel";
import { PublishedProductEditor } from "@/features/product-submission/components/PublishedProductEditor";
import { RejectionNotice } from "@/features/product-submission/components/RejectionNotice";
import { deleteDraftProduct } from "@/features/product-submission/delete-actions";
import { getEditMode } from "@/features/product-submission/edit-rules";
import { listProductImages } from "@/features/product-submission/image-queries";
import { isRejected } from "@/features/product-submission/my-products";
import {
  getProductForEdit,
  getProductTechnologies,
  hasLiveEligibleLink,
  listProductFormOptions,
} from "@/features/product-submission/queries";
import { isProductOwner, requireProductMember } from "@/lib/auth/permissions";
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
      {/* Başlık ürünün durumuna göre değişir; Content içinde. Yüklenirken genel başlık gösterilir,
          böylece sayfada her durumda tam bir h1 olur. */}
      <Suspense
        fallback={
          <>
            <h1>{EDIT_TITLE}</h1>
            <p className="muted">Yükleniyor…</p>
          </>
        }
      >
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

  // Sözlükler, ürünün teknolojileri, "Yayında" olgunluğu için bağlantı bilgisi ve "Sil" düğmesinin
  // görünürlüğü için sahiplik birlikte okunur (silme yetkisi deleteDraftProduct'ta ayrıca denetlenir).
  // Görsellerin imzalı URL'leri üyelik kontrolünden sonra üretilir (ADR v8 §4.3 · önizlemede yetki).
  const [options, technologies, links, isOwner, images] = await Promise.all([
    listProductFormOptions(),
    getProductTechnologies(id),
    hasLiveEligibleLink(id),
    isProductOwner(id),
    listProductImages(id),
  ]);
  if (!options.ok) return titled(EDIT_TITLE, <ErrorMessage message={options.error} />);
  if (!technologies.ok) return titled(EDIT_TITLE, <ErrorMessage message={technologies.error} />);
  if (!links.ok) return titled(EDIT_TITLE, <ErrorMessage message={links.error} />);
  if (!images.ok) return titled(EDIT_TITLE, <ErrorMessage message={images.error} />);

  return (
    <>
      <h1>{EDIT_TITLE}</h1>
      {isRejected(product.status, product.rejection_reason) && product.rejection_reason ? (
        <RejectionNotice reason={product.rejection_reason} fields={product.rejected_fields} />
      ) : null}
      <ProductEditPanel
        productId={product.id}
        status={product.status}
        isOwner={isOwner}
        options={options.data}
        hasLiveEligibleLink={links.data}
        images={images.data}
        deleteAction={deleteDraftProduct}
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
