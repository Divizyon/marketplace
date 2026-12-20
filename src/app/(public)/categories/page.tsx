import type { Metadata } from "next";
import { Suspense } from "react";
import { categoryCovers, chartCovers, loadUnitCatalog } from "@/features/showcase/catalog";
import page from "@/features/showcase/components/CatalogPage.module.css";
import {
  CategoryDirectory,
  CategoryDirectorySkeleton,
} from "@/features/showcase/components/CategoryDirectory";
import { UnitBar } from "@/features/showcase/components/UnitBar";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { readUnit } from "@/shared/units/server";

export const metadata: Metadata = {
  title: "Kategoriler",
  description: "Divizyon ürünlerini kategoriye göre gez.",
};

type SearchParams = Promise<{ birim?: string | string[] }>;

/**
 * Kategoriler (DESIGN.md · Kategoriler): aktif kategoriler, ürün sayılarıyla. Birim seçiliyse
 * yalnız o birimin kategorileri, "Tümü"de birim başlıklarıyla gruplu (T-145). Oturumsuz.
 */
export default function CategoriesPage({ searchParams }: { searchParams: SearchParams }) {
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
        <Content searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Content({ searchParams }: { searchParams: SearchParams }) {
  const unit = await readUnit((await searchParams).birim);
  const catalog = await loadUnitCatalog(unit);
  if (!catalog.ok) return <ErrorMessage message={catalog.error} />;
  const covers = categoryCovers(catalog.data.products, await chartCovers(catalog.data.products));
  return (
    <CategoryDirectory
      categories={catalog.data.categories
        .filter((c) => c.isActive !== false)
        .map((c) => ({ ...c, cover: covers.get(c.value) ?? null }))}
      grouped={unit === null}
    />
  );
}
