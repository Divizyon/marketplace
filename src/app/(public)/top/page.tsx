import type { Metadata } from "next";
import { Suspense } from "react";
import {
  CHARTS,
  type ChartKey,
  chartCovers,
  isChartKey,
  loadUnitCatalog,
  rankChart,
  topCategoryCode,
} from "@/features/showcase/catalog";
import page from "@/features/showcase/components/CatalogPage.module.css";
import { TopChartSkeleton } from "@/features/showcase/components/TopChart";
import { CHART_LEADS, TopChartView } from "@/features/showcase/components/TopChartView";
import { UnitBar } from "@/features/showcase/components/UnitBar";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { readUnit } from "@/shared/units/server";

export const metadata: Metadata = {
  title: "Top listeler",
  description: "021 x Divizyon vitrinindeki yeni, gözde ve güncel ürünler.",
};

type SearchParams = Promise<{
  chart?: string | string[];
  category?: string | string[];
  birim?: string | string[];
}>;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function readChoice(searchParams: SearchParams) {
  const params = await searchParams;
  const raw = one(params.chart);
  const chart: ChartKey = isChartKey(raw) ? raw : "yeni";
  return { chart, category: one(params.category) || undefined, unit: params.birim };
}

/**
 * Top listeler (DESIGN.md · Top listeler): Yeni çıkanlar, Koleksiyonların gözdesi, Son
 * güncellenenler; başlık seçili listenin adıdır. Liste seçimi masaüstünde kenar çubuğundadır,
 * mobilde sayfadaki segmenttedir. Seçili birime göre süzülür (T-145). İsteğe bağlı kategori süzgeci. Seçim adreste durur (paylaşılabilir). Oturumsuz.
 * Adres okuyan parçalar kendi <Suspense> sınırındadır (cacheComponents).
 */
export default function TopPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className={page.page}>
      <header className={page.header}>
        <Suspense
          fallback={
            <>
              <h1>{CHARTS.yeni}</h1>
              <p className={page.lead}>{CHART_LEADS.yeni}</p>
            </>
          }
        >
          <Lead searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={null}>
          <UnitBar />
        </Suspense>
      </header>
      <Suspense fallback={<TopChartSkeleton />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Lead({ searchParams }: { searchParams: SearchParams }) {
  const { chart } = await readChoice(searchParams);
  return (
    <>
      <h1>{CHARTS[chart]}</h1>
      <p className={page.lead}>{CHART_LEADS[chart]}</p>
    </>
  );
}

async function Content({ searchParams }: { searchParams: SearchParams }) {
  const choice = await readChoice(searchParams);
  const { chart } = choice;
  // Seçili birimin ürünleri (T-145); kategori kodu, eski adres biçimi (ad) koda çevrilir.
  const catalog = await loadUnitCatalog(await readUnit(choice.unit));
  if (!catalog.ok) return <ErrorMessage message={catalog.error} />;
  const category = topCategoryCode(catalog.data, choice.category);
  const covers = await chartCovers(rankChart(catalog.data.products, chart, category));
  return <TopChartView catalog={catalog.data} chart={chart} category={category} covers={covers} />;
}
