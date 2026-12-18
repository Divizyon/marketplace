import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { computeStats, loadCatalog } from "@/features/showcase/catalog";
import page from "@/features/showcase/components/CatalogPage.module.css";
import { StatsSkeleton, StatsView } from "@/features/showcase/components/StatsView";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

export const metadata: Metadata = {
  title: "İstatistikler",
  description: "021 x Divizyon vitrini rakamlarla: ürünler, ekipler, kategoriler.",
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
  const catalog = await loadCatalog();
  if (!catalog.ok) return <ErrorMessage message={catalog.error} />;
  // "Son 6 ay" isteğin anına göre hesaplanır.
  await connection();
  return <StatsView stats={computeStats(catalog.data, new Date())} />;
}
