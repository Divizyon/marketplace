import type { Metadata } from "next";
import { Suspense } from "react";
import { ArchivedProducts } from "@/features/review/components/archived_products";
import { PublishedProducts } from "@/features/review/components/published_products";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Yayındaki ürünler" };

export default function PublishedProductsPage() {
  return (
    <section className={ui.stack}>
      <h1>Yayındaki ürünler</h1>
      <Suspense fallback={<p className={ui.muted}>Yükleniyor…</p>}>
        <PublishedProducts />
      </Suspense>
      <h2>Arşivlenmiş ürünler</h2>
      <Suspense fallback={<p className={ui.muted}>Yükleniyor…</p>}>
        <ArchivedProducts />
      </Suspense>
    </section>
  );
}
