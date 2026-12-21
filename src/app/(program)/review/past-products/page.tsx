import type { Metadata } from "next";
import { Suspense } from "react";
import { PastDraftsSection } from "@/features/review/past-products/components/PastDraftsSection";
import { ReviewPageHeader } from "@/features/review/components/ReviewPageHeader";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Geçmiş dönem ürünleri" };

/** İnce sayfa: yalnızca metadata, başlık ve <Suspense> sınırı (T-086). */
export default function PastProductsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string | string[];
    dq?: string | string[];
    page?: string | string[];
    dp?: string | string[];
  }>;
}) {
  return (
    <section className={ui.stack_loose}>
      <ReviewPageHeader
        title="Geçmiş dönem ürünleri"
        description="Önceki dönemlerin ürünlerini ekle, taslakları düzenle ve yayımla."
      />
      <Suspense fallback={<LoadingBlock label="Geçmiş dönem taslakları yükleniyor…" />}>
        <PastDraftsSection searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
