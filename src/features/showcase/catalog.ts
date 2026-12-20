import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import { fail, ok, type Result } from "@/shared/result";
import { listUnitCategories, unitCategoryCodes } from "@/shared/units/server";
import type { UnitCode } from "@/shared/units/units";
import { listLikeCounts } from "./likes";
import { listPublicCoverUrls } from "./queries";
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
  publishedAt: string | null;
  updatedAt: string | null;
  teamSlug: string | null;
  collectionCount: number;
  /** Son 30 günün görüntülenmesi; sayaç okunamazsa 0. Vitrin önerisidir, ödül ya da puan değil. */
  views30d: number;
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
};

type Row = {
  id: string | null;
  slug: string | null;
  name: string | null;
  summary: string | null;
  category: string | null;
  maturity: string | null;
  published_at: string | null;
  updated_at: string | null;
  team_slug: string | null;
};

export const loadCatalog = cache(async (): Promise<Result<Catalog>> => {
  const supabase = await createClient();
  const db = supabase.schema("marketplace");
  const [products, memberships, views, picks, categories, likeCounts] = await Promise.all([
    db
      .from("public_products")
      .select("id, slug, name, summary, category, maturity, published_at, updated_at, team_slug")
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
  ]);

  if (products.error) {
    console.error("[showcase] loadCatalog:", products.error.message);
    return fail("Ürün bilgileri şu an yüklenemiyor.");
  }
  // Koleksiyon sayısı okunamazsa sıralama yalnız onu kaybeder; sayfa çalışır.
  if (memberships.error)
    console.error("[showcase] loadCatalog koleksiyon:", memberships.error.message);

  // Görüntülenme okunamazsa yalnız "En çok bakılanlar" boş kalır; sayfa çalışır.
  if (views.error) console.error("[showcase] loadCatalog görüntülenme:", views.error.message);
  const viewCounts = new Map<string, number>();
  for (const v of views.data ?? []) {
    if (v.product_id) viewCounts.set(v.product_id, v.views_30d ?? 0);
  }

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
            maturity: (p.maturity as Maturity | null) ?? null,
            publishedAt: p.published_at,
            updatedAt: p.updated_at,
            teamSlug: p.team_slug,
            collectionCount: inCollections.get(p.id) ?? 0,
            views30d: viewCounts.get(p.id) ?? 0,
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

  return ok({
    products: list,
    categories: (categories.ok ? categories.data : []).map((c) => ({
      value: c.code,
      label: c.label,
      count: perCategory.get(c.code) ?? 0,
      unit: c.unit,
      isActive: c.isActive,
    })),
  });
});

/**
 * Seçili birime daraltılmış katalog (T-145): yalnız birimin kategorilerindeki ürünler ve o
 * kategoriler. `codes` null ise (birim yok ya da birim bilgisi okunamadı) katalog aynen döner.
 */
export function narrowCatalog(catalog: Catalog, codes: readonly string[] | null): Catalog {
  if (!codes) return catalog;
  const allowed = new Set(codes);
  return {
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
  bakilan: "En çok bakılanlar",
  begenilen: "En çok beğenilenler",
} as const;
export type ChartKey = keyof typeof CHARTS;
export const CHART_SIZE = 20;

export function isChartKey(value: unknown): value is ChartKey {
  return typeof value === "string" && Object.hasOwn(CHARTS, value);
}

const time = (value: string | null) => (value ? Date.parse(value) || 0 : 0);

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
  const byNewest = (a: CatalogProduct, b: CatalogProduct) =>
    time(b.publishedAt) - time(a.publishedAt) || a.name.localeCompare(b.name, "tr");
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
            : pool.sort(byNewest);
  return sorted.slice(0, CHART_SIZE);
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
 * Kategori kapağı: kategorinin kapağı olan ürünlerinden en çok beğenileni; beğeni eşitse en çok
 * görüntülenen, o da eşitse en yeni yayımlanan (kararlı sıra). Kategori kodu → kapak adresi;
 * kapaklı ürünü olmayan kategori haritada yoktur.
 */
export function categoryCovers(
  products: readonly CatalogProduct[],
  covers: ReadonlyMap<string, string | null>,
): Map<string, string> {
  const better = (a: CatalogProduct, b: CatalogProduct) =>
    b.likes - a.likes || b.views30d - a.views30d || time(b.publishedAt) - time(a.publishedAt);
  const best = new Map<string, string>();
  const withCover = products.filter((p) => covers.get(p.id)).sort(better);
  for (const p of withCover) {
    if (!best.has(p.categoryCode)) best.set(p.categoryCode, covers.get(p.id)!);
  }
  return best;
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

export type CatalogStats = {
  total: number;
  recent: number;
  recentMonths: number;
  teams: number;
  activeCategories: number;
  inCollections: number;
  months: { key: string; label: string; count: number }[];
  categories: { label: string; count: number }[];
  maturity: { label: string; count: number }[];
};

const RECENT_MONTHS = 6;

export function computeStats(catalog: Catalog, now: Date): CatalogStats {
  const { products } = catalog;
  const start = new Date(now.getFullYear(), now.getMonth() - (RECENT_MONTHS - 1), 1);
  const months = Array.from({ length: RECENT_MONTHS }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
    return {
      key: `${d.getFullYear()}-${d.getMonth()}`,
      label: d.toLocaleDateString("tr-TR", { month: "short" }),
      count: 0,
    };
  });
  const monthIndex = new Map(months.map((m, i) => [m.key, i]));
  let recent = 0;
  for (const p of products) {
    if (!p.publishedAt) continue;
    const d = new Date(p.publishedAt);
    const i = monthIndex.get(`${d.getFullYear()}-${d.getMonth()}`);
    if (i !== undefined && d >= start) {
      months[i].count += 1;
      recent += 1;
    }
  }

  const maturity = (Object.keys(MATURITY_LABELS) as Maturity[]).map((key) => ({
    label: MATURITY_LABELS[key],
    count: products.filter((p) => p.maturity === key).length,
  }));

  return {
    total: products.length,
    recent,
    recentMonths: RECENT_MONTHS,
    teams: new Set(products.map((p) => p.teamSlug).filter(Boolean)).size,
    activeCategories: catalog.categories.filter((c) => c.count > 0).length,
    inCollections: products.filter((p) => p.collectionCount > 0).length,
    months,
    categories: catalog.categories
      .filter((c) => c.count > 0)
      .sort((a, b) => b.count - a.count)
      .map(({ label, count }) => ({ label, count })),
    maturity,
  };
}
