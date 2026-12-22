import Link from "next/link";
import { buttonClass } from "@/shared/ui/Button";
import { CHARTS, type Catalog, type ChartKey, hasTrends, rankChart, topTeams } from "../catalog";
import { withPublishedDate } from "../group-by-month";
import { LikedPodium } from "./LikedPodium";
import { NewReleasesTimeline } from "./NewReleasesTimeline";
import { RisingBoard } from "./RisingBoard";
import { ScrollToHash } from "./ScrollToHash";
import { viewed_podium as ViewedPodium } from "./viewed_podium";
import { TopChart } from "./TopChart";
import { TopTeams } from "./TopTeams";
import { FAVORITES_SECTION_ID, chartHref } from "../top-chart-href";
import { TopChartControls } from "./TopChartControls";
import styles from "./TopChart.module.css";

/** Trendler sekmeleri. Diğer listeler (yeni, guncel) vitrin raflarından açılır, sekmesizdir. */
const TABS = (["bakilan", "yukselen", "begenilen", "ekipler"] as const).map((key) => ({
  key,
  label: CHARTS[key],
}));
const isTab = (chart: ChartKey) => TABS.some((tab) => tab.key === chart);

/** Sayfa başlığı: sekmelerde "Trendler", diğer listelerde liste adı. */
export const topTitle = (chart: ChartKey) => (isTab(chart) ? "Trendler" : CHARTS[chart]);

/** Listenin ne olduğunu söyleyen tek cümle (sayfa açıklaması). */
export const CHART_LEADS: Record<ChartKey, string> = {
  yeni: "En son yayımlanan ürünler, yayımlandıkları aya göre.",
  secilen: "Herkese açık koleksiyonlarda en çok yer alan ürünler.",
  guncel: "Ekiplerin en son güncellediği ürünler.",
  bakilan:
    "Son 30 gün: en çok ziyaret edilen ürünler. Bir vitrin önerisidir, puan ya da ödül değildir.",
  yukselen:
    "Son 7 gün: ziyareti önceki haftaya göre en çok artan ürünler. Bir vitrin önerisidir, puan ya da ödül değildir.",
  ekipler:
    "Son 30 gün: ürünleri toplamda en çok ziyaret edilen ekipler. Bir vitrin önerisidir, puan ya da ödül değildir.",
  begenilen:
    "Tüm zamanlar: giriş yapan katılımcıların en çok beğendiği ürünler. Bir vitrin önerisidir, puan ya da ödül değildir.",
};

/** Seçilen liste için kontroller + sıra ya da boş durum. Sayfa ve önizleme ortak kullanır. */
export function TopChartView({
  catalog,
  chart,
  category,
  covers,
  icons,
  base = "/top",
}: {
  base?: string;
  catalog: Catalog;
  chart: ChartKey;
  category?: string;
  covers: ReadonlyMap<string, string | null>;
  /** İkonlar (T-156): logo varsa logo, yoksa kapak. Verilmezse ikonlar kapaktan çizilir. */
  icons?: ReadonlyMap<string, string | null>;
}) {
  // Büyük görsel (izlenenler podyumu) kapaktır; ikon satırları logoyu tercih eder.
  const iconMap = icons ?? covers;
  const all = rankChart(catalog.products, chart, category);
  // Yeni çıkanlar ay ay gruplanır: tarihsiz ürün gösterilmez. `rankChart` tarihsizi sona atıp
  // CHART_SIZE'a kestiği için eleme tarihi dolu ürünlerden yer kapmaz (sayfalama yok).
  const ranked = chart === "yeni" ? withPublishedDate(all) : all;
  const favorites = chart === "begenilen" ? rankChart(catalog.products, "secilen", category) : [];
  // Ürün iki listede birden olabilir; ikon geçiş adı (icon-<slug>) sayfada tek kalsın.
  const likedIds = new Set(ranked.map((p) => p.id));
  // Yalnız aktif ve ürünü olan kategoriler (T-145); birim seçiliyse katalog zaten daraltılmıştır.
  const categories = catalog.categories.filter((c) => c.count > 0 && c.isActive !== false);
  const teams = chart === "ekipler" ? topTeams(catalog.products, category) : [];
  // Karşılaştırılacak hafta yoksa Yükselenler sekmesi gizlidir (adresle açılırsa görünür).
  const tabs = TABS.filter(
    ({ key }) => key !== "yukselen" || key === chart || hasTrends(catalog.products),
  );
  return (
    <>
      <TopChartControls
        charts={isTab(chart) ? tabs : []}
        chart={chart}
        categories={categories}
        category={category}
        base={base}
      />
      {teams.length > 0 ? (
        <TopTeams teams={teams} covers={covers} />
      ) : ranked.length > 0 ? (
        chart === "begenilen" ? (
          <>
            <LikedPodium products={ranked.slice(0, 3)} covers={iconMap} />
            {ranked.length > 3 ? (
              <TopChart products={ranked.slice(3)} chart={chart} covers={iconMap} offset={3} />
            ) : null}
          </>
        ) : chart === "bakilan" ? (
          <>
            <ViewedPodium products={ranked.slice(0, 5)} covers={covers} />
            {ranked.length > 5 ? (
              <TopChart products={ranked.slice(5, 11)} chart={chart} covers={iconMap} offset={5} />
            ) : null}
          </>
        ) : chart === "yukselen" ? (
          <RisingBoard products={ranked} covers={covers} icons={iconMap} />
        ) : chart === "yeni" ? (
          <NewReleasesTimeline products={ranked} covers={iconMap} />
        ) : (
          <TopChart products={ranked} chart={chart} covers={iconMap} />
        )
      ) : (
        <div className={styles.empty} role="status">
          <strong>Bu listede henüz {chart === "ekipler" ? "ekip" : "ürün"} yok</strong>
          <p>
            {chart === "bakilan" || chart === "ekipler"
              ? "Ürün sayfaları ziyaret edildikçe burada sıralanır."
              : chart === "begenilen"
                ? "Ürünler beğenildikçe burada sıralanır."
                : chart === "yukselen"
                  ? "Ziyareti önceki haftaya göre artan ürünler burada sıralanır."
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
      {favorites.length > 0 ? (
        <section
          id={FAVORITES_SECTION_ID}
          aria-labelledby={`${FAVORITES_SECTION_ID}-title`}
          className={styles.section}
        >
          <h2 id={`${FAVORITES_SECTION_ID}-title`}>{CHARTS.secilen}</h2>
          <p>{CHART_LEADS.secilen}</p>
          <TopChart
            products={favorites}
            chart="secilen"
            covers={iconMap}
            morphIds={new Set(favorites.filter((p) => !likedIds.has(p.id)).map((p) => p.id))}
          />
          <ScrollToHash id={FAVORITES_SECTION_ID} />
        </section>
      ) : null}
    </>
  );
}
