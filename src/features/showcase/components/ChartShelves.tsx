import { ChevronRight } from "lucide-react";
import Link from "next/link";
import {
  CHARTS,
  chartCovers,
  editorsPicks,
  isChartKey,
  loadUnitCatalog,
  rankChart,
  type CatalogProduct,
} from "../catalog";
import { readUnit } from "@/shared/units/server";
import { UNIT_PARAM } from "@/shared/units/units";
import { chartHref } from "../top-chart-href";
import { PosterStrip, type PosterProduct } from "./PosterStrip";
import { ShowcaseHero } from "./ShowcaseHero";
import styles from "./PersonalShelves.module.css";

/**
 * Vitrinde gösterilen listeler, bu sırayla (T-137: üstteki karuseldeki Editörün seçtiklerinden sonra
 * Yeni çıkanlar, sonra En çok bakılanlar). Katalogda tanımlı olmayan liste atlanır.
 */
const SHELVES = ["yeni", "bakilan", "secilen", "guncel"].filter(isChartKey);
const SHELF_SIZE = 10;
const HERO_SIZE = 5;

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

/** Seçili birimin katalogu (T-145): adres, yoksa çerez. */
async function unitCatalog(searchParams: SearchParams) {
  return loadUnitCatalog(await readUnit((await searchParams)[UNIT_PARAM]));
}

async function withCovers(products: readonly CatalogProduct[]): Promise<PosterProduct[]> {
  const covers = await chartCovers(products);
  return products.map(({ id, slug, name, summary, category, maturity }) => ({
    id,
    slug,
    name,
    summary,
    category,
    maturity,
    cover: covers.get(id) ?? null,
  }));
}

/**
 * Vitrin karuseli (T-137, DESIGN.md · Vitrin karuseli): Program Ekibi'nin işaretlediği Editörün
 * seçtikleri, en son işaretlenen önde. İşaretli ürün yoksa en yeni ürünler gösterilir. Katalog
 * okunamazsa ya da ürün yoksa hiç çizilmez (seçili birimle süzülür; yanındaki öne çıkan koleksiyon tüm genişliği alır).
 */
export async function HeroCarousel({ searchParams }: { searchParams: SearchParams }) {
  const catalog = await unitCatalog(searchParams);
  if (!catalog.ok) return null;
  const picks = editorsPicks(catalog.data.products).slice(0, HERO_SIZE);
  if (picks.length > 0) {
    return (
      <ShowcaseHero
        products={await withCovers(picks)}
        label="Editörün seçtikleri"
        flag="Editörün seçimi"
      />
    );
  }
  const items = rankChart(catalog.data.products, "yeni").slice(0, HERO_SIZE);
  if (items.length === 0) return null;
  return <ShowcaseHero products={await withCovers(items)} />;
}

/**
 * Vitrin rafları (uygulama mağazası düzeni): seçili birimde her top liste için ilk ürünlerin poster şeridi ve
 * "Tümünü gör". Boş liste çizilmez; katalog okunamazsa raflar sessizce düşer (vitrin yine açılır).
 */
export async function ChartShelves({ searchParams }: { searchParams: SearchParams }) {
  const catalog = await unitCatalog(searchParams);
  if (!catalog.ok) return null;
  const lists = SHELVES.map((key) => ({
    key,
    items: rankChart(catalog.data.products, key).slice(0, SHELF_SIZE),
  })).filter((list) => list.items.length > 0);
  if (lists.length === 0) return null;
  const all = await withCovers(lists.flatMap((list) => list.items));
  const byId = new Map(all.map((product) => [product.id, product]));

  return (
    <div className={styles.shelves}>
      {lists.map(({ key, items }) => (
        <PosterShelf
          key={key}
          id={`chart-shelf-${key}`}
          title={CHARTS[key]}
          href={chartHref(key)}
          products={items.map((item) => byId.get(item.id)!)}
        />
      ))}
    </div>
  );
}

/** Başlık bağlantısı "Başlık ›" (listeye gider) ve altında poster şeridi. */
export function PosterShelf({
  id,
  title,
  href,
  products,
}: {
  id: string;
  title: string;
  href: string;
  products: readonly PosterProduct[];
}) {
  return (
    <section aria-labelledby={id} className={styles.shelf}>
      <div className={styles.header}>
        <h2 id={id}>
          <Link href={href} className={styles.header_link}>
            {title}
            <ChevronRight size={22} strokeWidth={2.5} aria-hidden />
          </Link>
        </h2>
      </div>
      <PosterStrip products={products} />
    </section>
  );
}
