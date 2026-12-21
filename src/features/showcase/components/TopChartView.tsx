import Link from "next/link";
import { buttonClass } from "@/shared/ui/Button";
import { CHARTS, type Catalog, type ChartKey, rankChart } from "../catalog";
import { withPublishedDate } from "../group-by-month";
import { LikedPodium } from "./LikedPodium";
import { NewReleasesTimeline } from "./NewReleasesTimeline";
import { viewed_podium as ViewedPodium } from "./viewed_podium";
import { TopChart } from "./TopChart";
import { chartHref } from "../top-chart-href";
import { TopChartControls } from "./TopChartControls";
import styles from "./TopChart.module.css";

/** Dar ekranda segmentte görünen kısa ad. */
const SHORT: Record<ChartKey, string> = {
  yeni: "Yeni",
  secilen: "Gözde",
  guncel: "Güncel",
  bakilan: "Bakılan",
  begenilen: "Beğeni",
};

const CHART_OPTIONS = (Object.keys(CHARTS) as ChartKey[]).map((key) => ({
  key,
  label: CHARTS[key],
  short: SHORT[key],
}));

/** Listenin ne olduğunu söyleyen tek cümle (sayfa açıklaması). */
export const CHART_LEADS: Record<ChartKey, string> = {
  yeni: "En son yayımlanan ürünler, yayımlandıkları aya göre.",
  secilen: "Herkese açık koleksiyonlarda en çok yer alan ürünler.",
  guncel: "Ekiplerin en son güncellediği ürünler.",
  bakilan:
    "Son 30 günde en çok görüntülenen ürünler. Bir vitrin önerisidir, puan ya da ödül değildir.",
  begenilen:
    "Giriş yapan katılımcıların en çok beğendiği ürünler. Bir vitrin önerisidir, puan ya da ödül değildir.",
};

/** Seçilen liste için kontroller + sıra ya da boş durum. Sayfa ve önizleme ortak kullanır. */
export function TopChartView({
  catalog,
  chart,
  category,
  covers,
  base = "/top",
}: {
  base?: string;
  catalog: Catalog;
  chart: ChartKey;
  category?: string;
  covers: ReadonlyMap<string, string | null>;
}) {
  const all = rankChart(catalog.products, chart, category);
  // Yeni çıkanlar ay ay gruplanır: tarihsiz ürün gösterilmez. `rankChart` tarihsizi sona atıp
  // CHART_SIZE'a kestiği için eleme tarihi dolu ürünlerden yer kapmaz (sayfalama yok).
  const ranked = chart === "yeni" ? withPublishedDate(all) : all;
  // Yalnız aktif ve ürünü olan kategoriler (T-145); birim seçiliyse katalog zaten daraltılmıştır.
  const categories = catalog.categories.filter((c) => c.count > 0 && c.isActive !== false);
  return (
    <>
      <TopChartControls
        charts={CHART_OPTIONS}
        chart={chart}
        categories={categories}
        category={category}
        base={base}
      />
      {ranked.length > 0 ? (
        chart === "begenilen" ? (
          <>
            <LikedPodium products={ranked.slice(0, 3)} covers={covers} />
            {ranked.length > 3 ? (
              <TopChart products={ranked.slice(3)} chart={chart} covers={covers} offset={3} />
            ) : null}
          </>
        ) : chart === "bakilan" ? (
          <>
            <ViewedPodium products={ranked.slice(0, 5)} covers={covers} />
            {ranked.length > 5 ? (
              <TopChart products={ranked.slice(5, 11)} chart={chart} covers={covers} offset={5} />
            ) : null}
          </>
        ) : chart === "yeni" ? (
          <NewReleasesTimeline products={ranked} covers={covers} />
        ) : (
          <TopChart products={ranked} chart={chart} covers={covers} />
        )
      ) : (
        <div className={styles.empty} role="status">
          <strong>Bu listede henüz ürün yok</strong>
          <p>
            {chart === "secilen"
              ? "Ürünler herkese açık bir koleksiyona eklendikçe burada sıralanır."
              : chart === "bakilan"
                ? "Ürün sayfaları görüntülendikçe burada sıralanır."
                : chart === "begenilen"
                  ? "Ürünler beğenildikçe burada sıralanır."
                  : "Bu kategoride vitrinde yayında ürün bulunmuyor."}
          </p>
          {category ? (
            <Link
              href={chartHref(chart, undefined, base)}
              className={buttonClass({ variant: "secondary" })}
            >
              Tüm kategorileri göster
            </Link>
          ) : null}
        </div>
      )}
    </>
  );
}
