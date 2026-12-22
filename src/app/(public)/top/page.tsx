import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  type ChartKey,
  chartCovers,
  isChartKey,
  loadUnitCatalog,
  rankChart,
  topTeams,
  topCategoryCode,
} from "@/features/showcase/catalog";
import { withLogoIcons } from "@/features/showcase/queries";
import page from "@/features/showcase/components/CatalogPage.module.css";
import { TopChartSkeleton } from "@/features/showcase/components/TopChart";
import { CHART_LEADS, TopChartView, topTitle } from "@/features/showcase/components/TopChartView";
import { UnitBar } from "@/features/showcase/components/UnitBar";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { chartHref } from "@/features/showcase/top-chart-href";
import { readUnit } from "@/shared/units/server";

export const metadata: Metadata = {
  title: "Trendler",
  description: "Divizyon vitrininde en çok ziyaret edilen ve en çok beğenilen ürünler.",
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
  // Eski "Koleksiyonların gözdesi" adresi, En çok beğenilenler sayfasındaki bölüme gider (T-168).
  if (raw === "secilen") {
    const href = chartHref(raw, one(params.category) || undefined);
    const unit = one(params.birim);
    redirect(unit ? href.replace("#", `&birim=${encodeURIComponent(unit)}#`) : href);
  }
  const chart: ChartKey = isChartKey(raw) ? raw : "bakilan";
  return { chart, category: one(params.category) || undefined, unit: params.birim };
}

/**
 * Trendler (DESIGN.md · Top listeler): En çok ziyaret edilenler, Haftanın yükselenleri, En çok beğenilenler ve En çok bakılan ekipler sekmeleri.
 * Vitrin raflarının gittiği Yeni çıkanlar ve Son güncellenenler sekmesizdir, başlık liste adıdır.
 * Seçili birime göre süzülür (T-145). İsteğe bağlı kategori süzgeci. Seçim adreste durur (paylaşılabilir). Oturumsuz.
 * Adres okuyan parçalar kendi <Suspense> sınırındadır (cacheComponents).
 */
export default function TopPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className={page.page}>
      <header className={page.header}>
        <Suspense
          fallback={
            <>
              <h1>{topTitle("bakilan")}</h1>
              <p className={page.lead}>{CHART_LEADS.bakilan}</p>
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
      <h1>{topTitle(chart)}</h1>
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
  const ranked = rankChart(catalog.data.products, chart, category);
  // En çok beğenilenler, altındaki Koleksiyonların gözdesi bölümünün kapaklarını da ister (T-168).
  const favorites =
    chart === "begenilen" ? rankChart(catalog.data.products, "secilen", category) : [];
  // Ekip kartının kapağı, ekibin en çok ziyaret edilen ürünündendir.
  const teamProducts =
    chart === "ekipler" ? topTeams(catalog.data.products, category).map((team) => team.top) : [];
  const covers = await chartCovers([...ranked, ...favorites, ...teamProducts]);
  const icons = await withLogoIcons(covers);
  return (
    <TopChartView
      catalog={catalog.data}
      chart={chart}
      category={category}
      covers={covers}
      icons={icons}
    />
  );
}
