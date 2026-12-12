import type { Metadata } from "next";
import { Suspense } from "react";
import { PeriodsSection } from "@/features/review/periods/components/PeriodsSection";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Dönemler" };

/**
 * İnce sayfa: yalnızca metadata, başlık ve <Suspense> sınırı (AGENTS.md · Klasör yapısı).
 * Yetki ve veri okuma `PeriodsSection` içindedir (T-093).
 */
export default function PeriodsPage() {
  return (
    <section className={ui.stack_loose}>
      <h1>Dönemler</h1>
      <Suspense fallback={<LoadingBlock label="Dönemler yükleniyor…" />}>
        <PeriodsSection />
      </Suspense>
    </section>
  );
}
