import type { Metadata } from "next";
import { Suspense } from "react";
import { loadUnitCatalog } from "@/features/showcase/catalog";
import page from "@/features/showcase/components/CatalogPage.module.css";
import {
  CategoryDirectory,
  CategoryDirectorySkeleton,
} from "@/features/showcase/components/CategoryDirectory";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { readUnit } from "@/shared/units/server";

export const metadata: Metadata = {
  title: "Kategoriler",
  description: "Divizyon ürünlerini kategoriye göre gez.",
};

type SearchParams = Promise<{ birim?: string | string[] }>;

/**
 * Kategoriler (DESIGN.md · Kategoriler): aktif kategoriler, ürün sayılarıyla. Her birim
 * ayrı sekmedir (`?sekme=`); seçili birim (`birim`) yalnız açılış sekmesini belirler. Oturumsuz.
 */
export default function CategoriesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className={page.page}>
      <header className={page.header}>
        <h1>Kategoriler</h1>
        <p className={page.lead}>Bir kategori seç, vitrin yalnız o alandaki ürünleri göstersin.</p>
      </header>
      <Suspense fallback={<CategoryDirectorySkeleton />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Content({ searchParams }: { searchParams: SearchParams }) {
  const unit = await readUnit((await searchParams).birim);
  const catalog = await loadUnitCatalog(null);
  if (!catalog.ok) return <ErrorMessage message={catalog.error} />;
  return (
    <CategoryDirectory
      categories={catalog.data.categories.filter((c) => c.isActive !== false)}
      unit={unit}
    />
  );
}
