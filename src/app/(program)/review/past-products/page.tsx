import type { Metadata } from "next";
import { Suspense } from "react";
import { PastDraftsSection } from "@/features/review/past-products/components/PastDraftsSection";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Geçmiş dönem ürünleri" };

/** İnce sayfa: yalnızca metadata, başlık ve <Suspense> sınırı (T-086). */
export default function PastProductsPage() {
  return (
    <section className={ui.stack_loose}>
      <h1>Geçmiş dönem ürünleri</h1>
      <Suspense fallback={<LoadingBlock label="Geçmiş dönem taslakları yükleniyor…" />}>
        <PastDraftsSection />
      </Suspense>
    </section>
  );
}
