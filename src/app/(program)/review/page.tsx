import type { Metadata } from "next";
import { Suspense } from "react";
import { ReviewQueueSection } from "@/features/review/components/ReviewQueueSection";
import type { RawReviewSearchParams } from "@/features/review/queue-schemas";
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
    <section className={ui.stack}>
      <h1>İnceleme kuyruğu</h1>
      <Suspense fallback={<p className={ui.muted}>İnceleme kuyruğu yükleniyor…</p>}>
        <ReviewQueueSection searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
