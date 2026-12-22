import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AppListShelves } from "@/features/showcase/components/AppListShelves";
import page from "@/features/showcase/components/CatalogPage.module.css";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";

export const metadata: Metadata = {
  title: "Listeler",
  description: "Divizyon ürünlerinden konu konu seçilmiş kısa listeler.",
};

/** Listeler (DESIGN.md · Listeler): elle seçilmiş ürünler, vitrindeki gibi raf raf. Oturumsuz. */
export default function ListsPage() {
  return (
    <section className={page.page}>
      <header className={page.header}>
        <h1>Listeler</h1>
        <p className={page.lead}>Divizyon ürünlerinden konu konu seçilmiş kısa listeler.</p>
      </header>
      <Suspense fallback={<LoadingBlock />}>
        <Lists />
      </Suspense>
    </section>
  );
}

async function Lists() {
  // Veri build'de değil, istekte okunur.
  await connection();
  return <AppListShelves />;
}
