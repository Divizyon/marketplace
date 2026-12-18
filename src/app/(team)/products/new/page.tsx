import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductForm } from "@/features/product-submission/components/ProductForm";
import { getProductPeriod, listProductFormOptions } from "@/features/product-submission/queries";
import { canCreateProduct, PRODUCT_CREATOR_REQUIRED } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import layout from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Yeni ürün" };

/** Ürün kaydı (US-1.1.1). Korumalı sayfa kalıbı: (team)/products/page.tsx. */
export default function NewProductPage() {
  return (
    <section className={layout.stack_loose}>
      <h1>Yeni ürün</h1>
      <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
        <Content />
      </Suspense>
    </section>
  );
}

async function Content() {
  const user = await requireUser("/products/new");
  // AC-1.1.1-09: doğrudan adrese giren yetkisiz kullanıcı formu görmez. saveDraft ayrıca kontrol eder.
  if (!(await canCreateProduct())) {
    return <ErrorMessage message={PRODUCT_CREATOR_REQUIRED} />;
  }
  const [options, period] = await Promise.all([listProductFormOptions(), getProductPeriod(null)]);
  if (!options.ok) return <ErrorMessage message={options.error} />;
  // Ürün id'si burada üretilir, create_draft_product'a p_id olarak gider (tekrar basışta aynı ürün).
  // requireUser cookie okuduğu için bu nokta istek anındadır; io() gerekmez.
  return (
    <ProductForm
      options={options.data}
      newProductId={crypto.randomUUID()}
      draft_owner_id={user.id}
      period={period}
    />
  );
}
