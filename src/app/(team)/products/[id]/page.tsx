import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LockedNotice } from "@/features/product-submission/components/LockedNotice";
import { RejectionNotice } from "@/features/product-submission/components/RejectionNotice";
import { getEditMode } from "@/features/product-submission/edit-rules";
import { isRejected } from "@/features/product-submission/my-products";
import { getProductForEdit } from "@/features/product-submission/queries";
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
  await requireUser(`/products/${id}`);
  // Üyelik kontrolü lib/auth'ta (AC-1.1.2-02). TODO(Tech Lead): şu an "henüz yazılmadı" hatası fırlatır.
  await requireProductMember(id);

  const result = await getProductForEdit(id);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  if (result.data.kind === "not_found") notFound();

  const { product } = result.data;
  const mode = getEditMode(product.status);
  if (mode !== "open") return <LockedNotice mode={mode} />;

  return (
    <>
      {isRejected(product.status, product.rejection_reason) && product.rejection_reason ? (
        <RejectionNotice reason={product.rejection_reason} fields={product.rejected_fields} />
      ) : null}
      {/* TODO(T-002 #30): ProductForm dolu değerle, saveDraft, çakışma mesajı ve çıkış uyarısı (Aşama 2). */}
    </>
  );
}
