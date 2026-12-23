import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { computeStats, loadCatalog } from "@/features/showcase/catalog";
import { loadMissingInfo } from "@/features/showcase/missing-info";
import page from "@/features/showcase/components/CatalogPage.module.css";
import { loadStatsExtras } from "@/features/showcase/stats-extras";
import { StatsSkeleton, StatsView } from "@/features/showcase/components/StatsView";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

export const metadata: Metadata = {
  title: "İstatistikler",
  description: "Divizyon vitrini rakamlarla: ürünler, ekipler, kategoriler.",
};

/** İstatistikler (DESIGN.md · İstatistikler): vitrindeki Yayında ürünlerden hesaplanır. Oturumsuz. */
export default function StatsPage() {
  return (
    <section className={page.page}>
      <header className={page.header}>
        <h1>İstatistikler</h1>
        <p className={page.lead}>
          Vitrinde yayında olan ürünlerden, her açılışta yeniden hesaplanır.
        </p>
      </header>
      <Suspense fallback={<StatsSkeleton />}>
        <Content />
      </Suspense>
    </section>
  );
}

async function Content() {
  // Veritabanı yavaşken build düşmesin: veri build'de değil, istekte okunur.
  await connection();
  const [catalog, extras] = await Promise.all([loadCatalog(), loadStatsExtras()]);
  if (!catalog.ok) return <ErrorMessage message={catalog.error} />;
  return <StatsView stats={computeStats(catalog.data, extras)} missing={await loadMissingInfo()} />;
}
