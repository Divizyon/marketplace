import type { Metadata } from "next";
import { Suspense } from "react";
import { NewPastProductSection } from "@/features/review/past-products/components/NewPastProductSection";
import { ReviewPageHeader } from "@/features/review/components/ReviewPageHeader";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Geçmiş Dönem Ürünü Ekle" };

/** İnce sayfa: yalnızca metadata, başlık ve <Suspense> sınırı (T-086). */
export default function NewPastProductPage() {
  return (
    <section className={ui.stack_loose}>
      <ReviewPageHeader title="Geçmiş Dönem Ürünü Ekle" />
      <Suspense fallback={<LoadingBlock label="Form yükleniyor…" />}>
        <NewPastProductSection />
      </Suspense>
    </section>
  );
}
