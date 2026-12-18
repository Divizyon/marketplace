import type { Metadata } from "next";
import { Suspense } from "react";
import { MissingInfoSection } from "@/features/review/missing-info/components/MissingInfoSection";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Eksik bilgiler" };

type MissingInfoPageProps = {
  searchParams: Promise<{ field?: string | string[] }>;
};

/**
 * İnce sayfa: yalnızca metadata, başlık ve <Suspense> sınırı (AGENTS.md · Klasör yapısı).
 * Yetki kontrolü ve veri okuma `MissingInfoSection` içindedir (T-085).
 */
export default function MissingInfoPage({ searchParams }: MissingInfoPageProps) {
  return (
    <section className={ui.stack_loose}>
      <h1>Eksik bilgiler</h1>
      <Suspense fallback={<LoadingBlock label="Eksik bilgiler yükleniyor…" />}>
        <MissingInfoSection searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
