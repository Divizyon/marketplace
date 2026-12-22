import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/server";
import { PUBLIC_CACHE_LIFE, SHOWCASE_TAGS } from "@/shared/cache/tags";
import { listPeriods } from "@/shared/periods/queries";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import { fail, ok, type Result } from "@/shared/result";
import { listUnitCategories, unitCategoryCodes } from "@/shared/units/server";
import { UNIT_ALL, UNIT_PARAM, UNITS, type UnitCode } from "@/shared/units/units";
import { publicEngagementDb } from "./engagement-db";
import { listLikeCounts } from "./likes";
import { PRODUCTS_ANCHOR } from "@/shared/ui/category-href";
import { OTHER_CATEGORY_LABEL } from "./other-category";
import { listPublicCoverUrls } from "./queries";
import type { StatsExtras } from "./stats-extras";
import type { ShowcaseProduct } from "./types";

/**
 * Kategoriler, İstatistikler ve Top listeler ekranlarının verisi. Yalnız vitrin görünümlerinden
 * okur (`public_products`, `public_collection_products`): yeni tablo ya da yetki gerektirmez.
 * Bütün Yayında ürünler tek turda okunur; sayılar uygulamada hesaplanır (ürün sayısı yüzlerle
 * sınırlı). shortcut: ürün sayısı binleri geçerse sayımlar bir veritabanı görünümüne taşınmalı.
 */
const ROW_LIMIT = 5000;

export type CatalogProduct = ShowcaseProduct & {
  /** Kategori kodu (`category` ekranda görünen addır; üç birimde de "Diğer" var, süzme koda göre). */
  categoryCode: string;
  /** Program dönemi (`public_products.period_id`); dönemsiz ürün `null`. */
  periodId: string | null;
  publishedAt: string | null;
  updatedAt: string | null;
  teamSlug: string | null;
  teamName?: string | null;
  collectionCount: number;
  /** Son 30 günün görüntülenmesi; sayaç okunamazsa 0. Vitrin önerisidir, ödül ya da puan değil. */
  views30d: number;
  /** Haftalık karşılaştırma (`public_product_view_trends`); görünüm okunamazsa yoktur. */
  trend?: { views7d: number; viewsPrev7d: number; views30dWeekAgo: number };
  /** Beğeni sayısı (`public_product_likes`, T-152); okunamazsa 0. */
  likes: number;

  /** Editörün seçimi işaret zamanı (T-137); işaretsiz ya da okunamazsa `null`. */
  editorsPickAt: string | null;
};

export type CatalogCategory = {
  value: string;
  label: string;
  count: number;
  /** Kategorinin birimi (T-145); migration uygulanmadan önce null. */
  unit?: string | null;
  /** Pasif kategori listelerde gösterilmez (T-145). */
  isActive?: boolean;
};

export type Catalog = {
  products: CatalogProduct[];
  categories: CatalogCategory[];
  /** Silinmemiş dönemler, en yeni önce; okunamazsa boş. */
  periods: { id: string; name: string }[];
};

type Row = {
  id: string | null;
  slug: string | null;
  name: string | null;
  summary: string | null;
  category: string | null;
  maturity: string | null;
  period_id: string | null;
  published_at: string | null;
  updated_at: string | null;
  team_slug: string | null;
  team_name: string | null;
};

async function readCatalogCached(): Promise<Catalog> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.products, SHOWCASE_TAGS.collections, SHOWCASE_TAGS.dictionaries);

  const supabase = await createPublicClient();
  const db = supabase.schema("marketplace");
  const [products, memberships, views, picks, categories, likeCounts, periods, trends] =
    await Promise.all([
      db
        .from("public_products")
        .select(
          "id, slug, name, summary, category, maturity, period_id, published_at, updated_at, team_slug, team_name",
        )
        .eq("status", "published")
        .limit(ROW_LIMIT),
      db
        .from("public_collection_products")
        .select("product_id")
        .eq("product_status", "published")
        .limit(ROW_LIMIT),
      db.from("public_product_views_30d").select("product_id, views_30d").limit(ROW_LIMIT),
      db.from("public_editors_picks").select("product_id, picked_at").limit(ROW_LIMIT),
      listUnitCategories(),
      // Beğeni okunamazsa yalnız "En çok beğenilenler" boş kalır; sayfa çalışır.
      listLikeCounts(ROW_LIMIT),
      listPeriods(supabase),
      (await publicEngagementDb())
        .from("public_product_view_trends")
        .select("product_id, views_7d, views_prev_7d, views_30d_week_ago")
        .limit(ROW_LIMIT),
    ]);

  if (products.error) {
    console.error("[showcase] loadCatalog:", products.error.message);
    throw new Error(products.error.message);
  }
  // Koleksiyon sayısı okunamazsa sıralama yalnız onu kaybeder; sayfa çalışır.
  if (memberships.error)
    console.error("[showcase] loadCatalog koleksiyon:", memberships.error.message);

  // Görüntülenme okunamazsa yalnız "En çok ziyaret edilenler" boş kalır; sayfa çalışır.
  if (views.error) console.error("[showcase] loadCatalog görüntülenme:", views.error.message);
  const viewCounts = new Map<string, number>();
  for (const v of views.data ?? []) {
    if (v.product_id) viewCounts.set(v.product_id, v.views_30d ?? 0);
  }

  // Eğilim okunamazsa (görünüm henüz yoksa da) yalnız Yükselenler ve sıra değişimi çizilmez.
  if (trends.error) console.error("[showcase] loadCatalog eğilim:", trends.error.message);
  const trendRows = new Map((trends.data ?? []).map((t) => [t.product_id, t]));

  // Editörün seçimi okunamazsa (görünüm henüz yoksa da) yalnız o bölüm çizilmez; sayfa çalışır.
  if (picks.error) console.error("[showcase] loadCatalog editörün seçimi:", picks.error.message);
  const pickedAt = new Map<string, string>();
  for (const p of picks.data ?? []) {
    if (p.product_id && p.picked_at) pickedAt.set(p.product_id, p.picked_at);
  }

  const inCollections = new Map<string, number>();
  for (const m of memberships.data ?? []) {
    if (m.product_id) inCollections.set(m.product_id, (inCollections.get(m.product_id) ?? 0) + 1);
  }

  const labels = new Map((categories.ok ? categories.data : []).map((c) => [c.code, c.label]));
  const list: CatalogProduct[] = ((products.data ?? []) as Row[]).flatMap((p) =>
    p.id && p.slug
      ? [
          {
            id: p.id,
            slug: p.slug,
            name: p.name ?? "",
            summary: p.summary ?? "",
            category: labels.get(p.category ?? "") ?? p.category ?? "",
            categoryCode: p.category ?? "",
            periodId: p.period_id,
            maturity: (p.maturity as Maturity | null) ?? null,
            publishedAt: p.published_at,
            updatedAt: p.updated_at,
            teamSlug: p.team_slug,
            teamName: p.team_name,
            collectionCount: inCollections.get(p.id) ?? 0,
            views30d: viewCounts.get(p.id) ?? 0,
            trend: trends.error
              ? undefined
              : {
                  views7d: trendRows.get(p.id)?.views_7d ?? 0,
                  viewsPrev7d: trendRows.get(p.id)?.views_prev_7d ?? 0,
                  views30dWeekAgo: trendRows.get(p.id)?.views_30d_week_ago ?? 0,
                },
            likes: likeCounts.get(p.id) ?? 0,
            editorsPickAt: pickedAt.get(p.id) ?? null,
          },
        ]
      : [],
  );

  const perCategory = new Map<string, number>();
  for (const p of products.data ?? []) {
    if (p.category) perCategory.set(p.category, (perCategory.get(p.category) ?? 0) + 1);
  }

  return {
    products: list,
    categories: (categories.ok ? categories.data : []).map((c) => ({
      value: c.code,
      label: c.label,
      count: perCategory.get(c.code) ?? 0,
      unit: c.unit,
      isActive: c.isActive,
    })),
    // Dönem listesi okunamazsa (hata loglanır) ürünler "Dönemsiz" altında kalır.
    periods: periods.ok ? periods.data.map(({ id, name }) => ({ id, name })) : [],
  };
}

export const loadCatalog = cache(async (): Promise<Result<Catalog>> => {
  try {
    return ok(await readCatalogCached());
  } catch {
    return fail("Ürün bilgileri şu an yüklenemiyor.");
  }
});

/**
 * Seçili birime daraltılmış katalog (T-145): yalnız birimin kategorilerindeki ürünler ve o
 * kategoriler. `codes` null ise (birim yok ya da birim bilgisi okunamadı) katalog aynen döner.
 */
export function narrowCatalog(catalog: Catalog, codes: readonly string[] | null): Catalog {
  if (!codes) return catalog;
  const allowed = new Set(codes);
  return {
    ...catalog,
    products: catalog.products.filter((p) => allowed.has(p.categoryCode)),
    categories: catalog.categories.filter((c) => allowed.has(c.value)),
  };
}

/** Seçili birimin katalogu; Kategoriler, Top ve vitrin rafları kullanır. */
export async function loadUnitCatalog(unit: UnitCode | null): Promise<Result<Catalog>> {
  const [catalog, codes] = await Promise.all([loadCatalog(), unitCategoryCodes(unit)]);
  return catalog.ok ? ok(narrowCatalog(catalog.data, codes)) : catalog;
}

// ---------- Top listeler ----------

export const CHARTS = {
  yeni: "Yeni çıkanlar",
  secilen: "Koleksiyonların gözdesi",
  guncel: "Son güncellenenler",
  bakilan: "En çok ziyaret edilenler",
  begenilen: "En çok beğenilenler",
  yukselen: "Yükselenler",
} as const;
export type ChartKey = keyof typeof CHARTS;
export const CHART_SIZE = 20;

export function isChartKey(value: unknown): value is ChartKey {
  return typeof value === "string" && Object.hasOwn(CHARTS, value);
}

const time = (value: string | null) => (value ? Date.parse(value) || 0 : 0);

const byNewest = (a: CatalogProduct, b: CatalogProduct) =>
  time(b.publishedAt) - time(a.publishedAt) || a.name.localeCompare(b.name, "tr");

/** Son 7 günde önceki 7 güne göre artan ziyaret; eğilim okunamadıysa 0. */
export const viewGrowth = ({ trend }: CatalogProduct) =>
  trend ? trend.views7d - trend.viewsPrev7d : 0;

/** Önceki haftanın ziyareti var mı; yoksa her ürün yükselmiş görünür, Yükselenler gösterilmez. */
export const hasTrends = (products: readonly CatalogProduct[]) =>
  products.some((p) => (p.trend?.viewsPrev7d ?? 0) > 0);

/** Sıra değişimi: + yükseldi, - düştü, 0 aynı; "new" bir hafta önce listede yoktu. */
export type RankChange = number | "new";

/**
 * En çok ziyaret edilenlerde ürünün bir hafta önceki sırasına göre değişimi, aynı kategori ve birim
 * içinde. Bir hafta önce hiç ziyaret yoksa karşılaştırma yapılamaz, boş döner.
 */
export function rankChanges(
  products: readonly CatalogProduct[],
  category?: string,
): Map<string, RankChange> {
  const weekAgo = (p: CatalogProduct) => p.trend?.views30dWeekAgo ?? 0;
  const before = new Map(
    products
      .filter((p) => weekAgo(p) > 0 && (!category || p.categoryCode === category))
      .sort((a, b) => weekAgo(b) - weekAgo(a) || byNewest(a, b))
      .map((p, index) => [p.id, index]),
  );
  if (before.size === 0) return new Map();
  return new Map(
    rankChart(products, "bakilan", category).map((p, index) => {
      const old = before.get(p.id);
      return [p.id, old === undefined ? "new" : old - index];
    }),
  );
}

/**
 * Bir listenin sırası. Eşitlikte yeni yayımlanan önce, sonra ada göre (kararlı sıra). `category`
 * kategori kodudur.
 */
export function rankChart(
  products: readonly CatalogProduct[],
  chart: ChartKey,
  category?: string,
): CatalogProduct[] {
  const pool = category ? products.filter((p) => p.categoryCode === category) : [...products];
  const sorted =
    chart === "bakilan"
      ? pool.filter((p) => p.views30d > 0).sort((a, b) => b.views30d - a.views30d || byNewest(a, b))
      : chart === "begenilen"
        ? pool.filter((p) => p.likes > 0).sort((a, b) => b.likes - a.likes || byNewest(a, b))
        : chart === "secilen"
          ? pool
              .filter((p) => p.collectionCount > 0)
              .sort((a, b) => b.collectionCount - a.collectionCount || byNewest(a, b))
          : chart === "guncel"
            ? pool.sort((a, b) => time(b.updatedAt) - time(a.updatedAt) || byNewest(a, b))
            : chart === "yukselen"
              ? pool
                  .filter((p) => viewGrowth(p) > 0)
                  .sort(
                    (a, b) =>
                      viewGrowth(b) - viewGrowth(a) ||
                      (b.trend?.views7d ?? 0) - (a.trend?.views7d ?? 0) ||
                      byNewest(a, b),
                  )
              : pool.sort(byNewest);
  return sorted.slice(0, CHART_SIZE);
}

export type TopTeam = { slug: string; name: string; views: number; products: number };

/**
 * Öne çıkan ekipler: ürünlerinin son 30 günlük ziyaret toplamına göre ilk 6. Eşitlikte ada göre;
 * ziyareti olmayan ekip listelenmez. `products` ekibin bu süzgeçteki ürün sayısıdır.
 */
export function topTeams(products: readonly CatalogProduct[], category?: string): TopTeam[] {
  const teams = new Map<string, TopTeam>();
  for (const p of products) {
    if (!p.teamSlug || !p.teamName || (category && p.categoryCode !== category)) continue;
    const team = teams.get(p.teamSlug) ?? {
      slug: p.teamSlug,
      name: p.teamName,
      views: 0,
      products: 0,
    };
    team.views += p.views30d;
    team.products += 1;
    teams.set(p.teamSlug, team);
  }
  return [...teams.values()]
    .filter((team) => team.views > 0)
    .sort((a, b) => b.views - a.views || a.name.localeCompare(b.name, "tr"))
    .slice(0, 6);
}

/** Editörün seçtikleri (T-137): yalnız işaretli ürünler, en yeni işaret önce. */
export function editorsPicks(products: readonly CatalogProduct[]): CatalogProduct[] {
  return products
    .filter((p) => p.editorsPickAt !== null)
    .sort(
      (a, b) => time(b.editorsPickAt) - time(a.editorsPickAt) || a.name.localeCompare(b.name, "tr"),
    );
}

/** Liste ürünlerinin ikon kapakları; okunamazsa ikonlar baş harfle çizilir. */
export async function chartCovers(products: readonly CatalogProduct[]) {
  const covers = await listPublicCoverUrls(products.map((p) => p.id));
  return covers.ok ? covers.data : new Map<string, string | null>();
}

/**
 * Adresteki Top kategori süzgeci: kategori kodu. Eski bağlantılar kategori adını taşıyordu; ad
 * katalogda tek bir kategoriye denk geliyorsa koduna çevrilir. Bilinmeyen değer olduğu gibi kalır
 * (liste boş görünür, "Tüm kategorileri göster" çıkar).
 */
export function topCategoryCode(catalog: Catalog, value: string | undefined): string | undefined {
  if (!value || catalog.categories.some((c) => c.value === value)) return value;
  const byLabel = catalog.categories.filter((c) => c.label === value);
  return byLabel.length === 1 ? byLabel[0].value : value;
}

// ---------- İstatistikler ----------

/** Bir çubuk ya da sütun: `href` varsa vitrinin o süzgeçle açılan adresi; `muted` gri satır. */
export type StatRow = {
  label: string;
  count: number;
  href?: string;
  muted?: boolean;
};

/**
 * Vitrini mevcut süzgeç parametreleriyle (`category`, `maturity`, `birim`) açan adres. Sayılar bütün
 * birimleri kapsar: birim çerezi sonucu daraltmasın diye diğer süzgeçler "Tümü" ile açılır (T-163).
 */
function statHref(param: string, values: readonly string[]): string {
  const q = new URLSearchParams(param === UNIT_PARAM ? {} : { [UNIT_PARAM]: UNIT_ALL });
  for (const value of values) q.append(param, value);
  return `/?${q}#${PRODUCTS_ANCHOR}`;
}

export type CatalogStats = {
  total: number;
  teams: number;
  activeCategories: number;
  inCollections: number;
  periods: StatRow[];
  categories: StatRow[];
  maturity: StatRow[];
  units: StatRow[];
  /** Kişi sayıları; okunamadıysa `null`. */
  people: StatsExtras["people"];
  /** Son 30 günde ilk `HIGHLIGHT_SIZE` ürün: bakılma, kaydedilme, koleksiyona eklenme. */
  topViewed: StatRow[];
  topSaved: StatRow[];
  topCollected: StatRow[];
};

const HIGHLIGHT_SIZE = 5;

function topRows(
  products: readonly CatalogProduct[],
  countOf: (product: CatalogProduct) => number,
): StatRow[] {
  return products
    .map((p) => ({ label: p.name, count: countOf(p), href: `/showcase/${p.slug}` }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "tr"))
    .slice(0, HIGHLIGHT_SIZE);
}

export function computeStats(catalog: Catalog, extras?: StatsExtras): CatalogStats {
  const { products } = catalog;

  // Dönem listesinde olmayan (silinmiş) dönem dönemsiz sayılır: satır toplamı ürün toplamına eşit kalır.
  const perPeriod = new Map<string, number>();
  let unassigned = 0;
  for (const p of products) {
    if (p.periodId && catalog.periods.some((d) => d.id === p.periodId)) {
      perPeriod.set(p.periodId, (perPeriod.get(p.periodId) ?? 0) + 1);
    } else unassigned += 1;
  }
  const periods: StatRow[] = catalog.periods
    .filter((d) => perPeriod.has(d.id))
    .map((d) => ({
      label: d.name,
      // Dönem sütunu bağlantı değildir: vitrinde `?period=` süzgeci yok, dönemler ana listede bölüm
      // olarak görünür (21 Ara kararı).
      count: perPeriod.get(d.id) ?? 0,
    }));
  if (unassigned > 0) periods.push({ label: "Dönemsiz", count: unassigned, muted: true });

  const maturity: StatRow[] = (Object.keys(MATURITY_LABELS) as Maturity[]).map((key) => ({
    label: MATURITY_LABELS[key],
    count: products.filter((p) => p.maturity === key).length,
    href: statHref("maturity", [key]),
  }));
  // Vitrinde "olgunluğu boş" süzgeci yok: bu satır tıklanamaz.
  const unspecified = products.filter((p) => !p.maturity || !(p.maturity in MATURITY_LABELS));
  if (unspecified.length > 0) {
    maturity.push({ label: "Belirtilmemiş", count: unspecified.length, muted: true });
  }

  // "Diğer" her birimde ayrı koddur: tek gri satırda toplanır ve en altta durur.
  const active = catalog.categories.filter((c) => c.count > 0);
  const others = active.filter((c) => c.label === OTHER_CATEGORY_LABEL);
  const categories: StatRow[] = active
    .filter((c) => c.label !== OTHER_CATEGORY_LABEL)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "tr"))
    .map(({ value, label, count }) => ({ label, count, href: statHref("category", [value]) }));
  if (others.length > 0) {
    categories.push({
      label: OTHER_CATEGORY_LABEL,
      count: others.reduce((sum, c) => sum + c.count, 0),
      muted: true,
      href: statHref(
        "category",
        others.map((c) => c.value),
      ),
    });
  }

  // Kategori sözlüğünde olmayan (ya da kategorisiz) ürünler satırlara girmez: toplam tutsun diye gri satır.
  const uncategorized = products.length - catalog.categories.reduce((sum, c) => sum + c.count, 0);
  if (uncategorized > 0)
    categories.push({ label: "Belirtilmemiş", count: uncategorized, muted: true });

  // Ürünün birimi kategorisinden gelir (`categories.unit`).
  const units: StatRow[] = UNITS.map(({ code, label }) => ({
    label,
    count: catalog.categories.filter((c) => c.unit === code).reduce((sum, c) => sum + c.count, 0),
    href: statHref(UNIT_PARAM, [code]),
  }));
  // Birimi boş kategorideki ürünler hiçbir birimde sayılmaz: toplam tutsun diye gri satır.
  const unitless = products.length - units.reduce((sum, r) => sum + r.count, 0);
  if (unitless > 0) units.push({ label: "Belirtilmemiş", count: unitless, muted: true });

  return {
    total: products.length,
    teams: new Set(products.map((p) => p.teamSlug).filter(Boolean)).size,
    activeCategories: catalog.categories.filter((c) => c.count > 0).length,
    inCollections: products.filter((p) => p.collectionCount > 0).length,
    periods,
    categories,
    maturity,
    units,
    people: extras?.people ?? null,
    topViewed: topRows(products, (p) => p.views30d),
    topSaved: topRows(products, (p) => extras?.saves.get(p.id) ?? 0),
    topCollected: topRows(products, (p) => extras?.collectionAdds.get(p.id) ?? 0),
  };
}
