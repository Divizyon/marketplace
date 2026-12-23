import type { Metadata } from "next";
import { Suspense } from "react";
import { ReviewPageHeader } from "@/features/review/components/ReviewPageHeader";
import { PendingCommentsSection } from "@/features/review/comments/components/PendingCommentsSection";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Yorumlar" };

/**
 * İnce sayfa: yalnızca metadata, başlık ve <Suspense> sınırı (AGENTS.md · Klasör yapısı).
 * Yetki ve veri okuma `PendingCommentsSection` içindedir (T-154).
 */
export default function CommentsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  return (
    <section className={ui.stack_loose}>
      <ReviewPageHeader
        title="Yorumlar"
        description="Onay bekleyen yorumlar. Onaylanan yorum ürün sayfasında yayımlanır; reddedilen yalnız yazanına, varsa gerekçesiyle görünür."
      />
      <Suspense fallback={<LoadingBlock label="Yorumlar yükleniyor…" />}>
        <PendingCommentsSection searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
