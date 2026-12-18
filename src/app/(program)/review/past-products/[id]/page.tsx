import type { Metadata } from "next";
import { Suspense } from "react";
import { PastProductEditSection } from "@/features/review/past-products/components/PastProductEditSection";
import { ReviewPageHeader } from "@/features/review/components/ReviewPageHeader";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Geçmiş dönem ürününü düzenle" };

async function PastProductEditLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PastProductEditSection product_id={id} />;
}

/** İnce sayfa: yalnızca metadata, başlık ve <Suspense> sınırı (T-087). */
export default function EditPastProductPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <section className={ui.stack_loose}>
      <ReviewPageHeader title="Geçmiş dönem ürününü düzenle" />
      <Suspense fallback={<LoadingBlock label="Ürün bilgileri yükleniyor…" />}>
        <PastProductEditLoader params={params} />
      </Suspense>
    </section>
  );
}
