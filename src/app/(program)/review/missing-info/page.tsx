import type { Metadata } from "next";
import { Suspense } from "react";
import { MissingInfoSection } from "@/features/review/missing-info/components/MissingInfoSection";
import { ReviewPageHeader } from "@/features/review/components/ReviewPageHeader";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Eksik bilgiler" };

type MissingInfoPageProps = {
  searchParams: Promise<{
    field?: string | string[];
    q?: string | string[];
    page?: string | string[];
  }>;
};

/**
 * İnce sayfa: yalnızca metadata, başlık ve <Suspense> sınırı (AGENTS.md · Klasör yapısı).
 * Yetki kontrolü ve veri okuma `MissingInfoSection` içindedir (T-085).
 */
export default function MissingInfoPage({ searchParams }: MissingInfoPageProps) {
  return (
    <section className={ui.stack_loose}>
      <ReviewPageHeader title="Eksik bilgiler"
        description="Ekibi, sprinti, dönemi ya da olgunluğu eksik ürünler. Tek tek ya da toplu ata."
      />
      <Suspense fallback={<LoadingBlock label="Eksik bilgiler yükleniyor…" />}>
        <MissingInfoSection searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
