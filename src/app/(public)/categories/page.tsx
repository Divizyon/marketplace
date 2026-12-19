import type { Metadata } from "next";
import { Suspense } from "react";
import { loadCatalog } from "@/features/showcase/catalog";
import page from "@/features/showcase/components/CatalogPage.module.css";
import {
  CategoryDirectory,
  CategoryDirectorySkeleton,
} from "@/features/showcase/components/CategoryDirectory";
import { UnitBar } from "@/features/showcase/components/UnitBar";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

export const metadata: Metadata = {
  title: "Kategoriler",
  description: "021 x Divizyon ürünlerini kategoriye göre gez.",
};

/** Kategoriler (DESIGN.md · Kategoriler): bütün kategoriler, ürün sayılarıyla. Oturumsuz. */
export default function CategoriesPage() {
  return (
    <section className={page.page}>
      <header className={page.header}>
        <h1>Kategoriler</h1>
        <p className={page.lead}>Bir kategori seç, vitrin yalnız o alandaki ürünleri göstersin.</p>
        <Suspense fallback={null}>
          <UnitBar />
        </Suspense>
      </header>
      <Suspense fallback={<CategoryDirectorySkeleton />}>
        <Content />
      </Suspense>
    </section>
  );
}

async function Content() {
  const catalog = await loadCatalog();
  if (!catalog.ok) return <ErrorMessage message={catalog.error} />;
  return <CategoryDirectory categories={catalog.data.categories} />;
}
