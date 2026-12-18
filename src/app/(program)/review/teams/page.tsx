import type { Metadata } from "next";
import { Suspense } from "react";
import { TeamsSection } from "@/features/review/teams/components/TeamsSection";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Ekipler" };

/**
 * İnce sayfa: yalnızca metadata, başlık ve <Suspense> sınırı (AGENTS.md · Klasör yapısı).
 * Yetki ve veri okuma `TeamsSection` içindedir (T-089).
 */
export default function TeamsPage() {
  return (
    <section className={ui.stack_loose}>
      <h1>Ekipler</h1>
      <Suspense fallback={<LoadingBlock label="Ekipler yükleniyor…" />}>
        <TeamsSection />
      </Suspense>
    </section>
  );
}
