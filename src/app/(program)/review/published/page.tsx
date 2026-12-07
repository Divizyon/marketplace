import type { Metadata } from "next";
import { Suspense } from "react";
import { PublishedProducts } from "@/features/review/components/published_products";

export const metadata: Metadata = { title: "Yayındaki ürünler" };

export default function PublishedProductsPage() {
  return (
    <section className="stack">
      <h1>Yayındaki ürünler</h1>
      <Suspense fallback={<p className="muted">Yükleniyor…</p>}>
        <PublishedProducts />
      </Suspense>
    </section>
  );
}
