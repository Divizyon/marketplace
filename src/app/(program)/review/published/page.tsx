import type { Metadata } from "next";
import { Suspense } from "react";
import { ArchivedProducts } from "@/features/review/components/archived_products";
import { PublishedProducts } from "@/features/review/components/published_products";
import { ReviewPageHeader } from "@/features/review/components/ReviewPageHeader";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Yayındaki ürünler" };

export default function PublishedProductsPage() {
  return (
    <section className={ui.stack_loose}>
      <ReviewPageHeader title="Yayındaki ürünler"
        description="Vitrindeki ürünleri yayından kaldır ya da arşivle; arşivdekileri yeniden yayına al."
      />
      <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
        <PublishedProducts />
      </Suspense>
      <h2>Arşivlenmiş ürünler</h2>
      <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
        <ArchivedProducts />
      </Suspense>
    </section>
  );
}
