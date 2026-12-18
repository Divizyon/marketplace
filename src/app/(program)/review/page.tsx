import type { Metadata } from "next";
import { Suspense } from "react";
import { ReviewQueueSection } from "@/features/review/components/ReviewQueueSection";
import type { RawReviewSearchParams } from "@/features/review/queue-schemas";
import { ReviewPageHeader } from "@/features/review/components/ReviewPageHeader";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "İnceleme kuyruğu" };

type ReviewQueuePageProps = {
  searchParams: Promise<RawReviewSearchParams>;
};

/**
 * İnce sayfa: yalnızca metadata, başlık ve <Suspense> sınırı (AGENTS.md · Klasör yapısı).
 * Yetki kontrolü ve veri okuma `ReviewQueueSection` içindedir (US-2.1.1).
 */
export default function ReviewQueuePage({ searchParams }: ReviewQueuePageProps) {
  return (
    <section className={ui.stack_loose}>
      <ReviewPageHeader title="İnceleme kuyruğu"
        description="Ürün ekiplerinin yayın ve güncelleme başvuruları. Bir satırı açıp önizle, sonra kararını ver."
      />
      <Suspense fallback={<LoadingBlock label="İnceleme kuyruğu yükleniyor…" />}>
        <ReviewQueueSection searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
