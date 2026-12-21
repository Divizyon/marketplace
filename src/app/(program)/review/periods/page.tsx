import type { Metadata } from "next";
import { Suspense } from "react";
import { PeriodsSection } from "@/features/review/periods/components/PeriodsSection";
import { ReviewPageHeader } from "@/features/review/components/ReviewPageHeader";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Dönemler" };

/**
 * İnce sayfa: yalnızca metadata, başlık ve <Suspense> sınırı (AGENTS.md · Klasör yapısı).
 * Yetki ve veri okuma `PeriodsSection` içindedir (T-093).
 */
export default function PeriodsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  return (
    <section className={ui.stack_loose}>
      <ReviewPageHeader
        title="Dönemler"
        description="Ürünlerin bağlandığı program dönemlerini tanımla ve düzenle."
      />
      <Suspense fallback={<LoadingBlock label="Dönemler yükleniyor…" />}>
        <PeriodsSection searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
