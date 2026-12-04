import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductForm } from "@/features/product-submission/components/ProductForm";
import { listProductFormOptions } from "@/features/product-submission/queries";
import { requireUser } from "@/lib/auth/session";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

export const metadata: Metadata = { title: "Yeni ürün" };

/** Ürün kaydı (US-1.1.1). Korumalı sayfa kalıbı: (team)/products/page.tsx. */
export default function NewProductPage() {
  return (
    <section className="stack">
      <h1>Yeni ürün</h1>
      <Suspense fallback={<p className="muted">Yükleniyor…</p>}>
        <Content />
      </Suspense>
    </section>
  );
}

async function Content() {
  await requireUser("/products/new");
  const options = await listProductFormOptions();
  if (!options.ok) return <ErrorMessage message={options.error} />;
  return <ProductForm options={options.data} />;
}
