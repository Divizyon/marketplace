import type { Metadata } from "next";
import { Suspense } from "react";
import { TeamsSection } from "@/features/review/teams/components/TeamsSection";
import { ReviewPageHeader } from "@/features/review/components/ReviewPageHeader";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Ekipler" };

/**
 * İnce sayfa: yalnızca metadata, başlık ve <Suspense> sınırı (AGENTS.md · Klasör yapısı).
 * Yetki ve veri okuma `TeamsSection` içindedir (T-089).
 */
export default function TeamsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; page?: string | string[] }>;
}) {
  return (
    <section className={ui.stack_loose}>
      <ReviewPageHeader
        title="Ekipler"
        description="Programdaki ekipleri ekle, düzenle ya da kaldır."
      />
      <Suspense fallback={<LoadingBlock label="Ekipler yükleniyor…" />}>
        <TeamsSection searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
