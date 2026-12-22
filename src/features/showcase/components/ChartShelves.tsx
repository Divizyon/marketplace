import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { AppIcon } from "@/shared/product-card/AppIcon";
import { ProductTile } from "@/shared/product-card/ProductTile";
import { formatDate } from "@/shared/format";
import { WheelStrip } from "@/shared/ui/WheelStrip";
import {
  CHARTS,
  chartCovers,
  editorsPicks,
  isChartKey,
  loadUnitCatalog,
  rankChart,
  type CatalogProduct,
  type ChartKey,
} from "../catalog";
import { withLogoIcons } from "../queries";
import { readUnit } from "@/shared/units/server";
import { UNIT_PARAM } from "@/shared/units/units";
import { chartHref } from "../top-chart-href";
import type { PosterProduct } from "./PosterStrip";
import { ProductPeek } from "./ProductPeek";
import { ShowcaseHero } from "./ShowcaseHero";
import { TopChart } from "./TopChart";
import styles from "./PersonalShelves.module.css";

/**
 * Vitrinde gösterilen listeler, bu sırayla (T-137: üstteki karuseldeki Editörün seçtiklerinden sonra
 * Yeni çıkanlar, sonra En çok ziyaret edilenler). Katalogda tanımlı olmayan liste atlanır. Koleksiyonların
 * gözdesi vitrinde raf değildir, En çok beğenilenler sayfasında bölümdür (T-168, PO kararı).
 */
const SHELVES = ["yeni", "bakilan", "guncel"].filter(isChartKey);
const SHELF_SIZE = 10;
/** Numaralı sıra iki sütunda üç satır kalsın. */
const SHELF_SIZES: Partial<Record<ChartKey, number>> = { bakilan: 6 };
const HERO_SIZE = 5;

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

/** Seçili birimin katalogu (T-145): adres, yoksa çerez. */
async function unitCatalog(searchParams: SearchParams) {
  return loadUnitCatalog(await readUnit((await searchParams)[UNIT_PARAM]));
}

async function withCovers(products: readonly CatalogProduct[]): Promise<PosterProduct[]> {
  const covers = await chartCovers(products);
  const icons = await withLogoIcons(covers);
  return products.map(({ id, slug, name, summary, category, maturity }) => ({
    id,
    slug,
    name,
    summary,
    category,
    maturity,
    cover: covers.get(id) ?? null,
    icon: icons.get(id) ?? null,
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
 * Vitrin rafları (uygulama mağazası düzeni): seçili birimde her top liste için ilk ürünler, başlık
 * listeye gider. Raflar aynı biçimde görünmesin diye her liste içeriğine uygun biçimde çizilir (bkz.
 * `ChartShelf`). Boş liste çizilmez; katalog okunamazsa raflar sessizce düşer (vitrin yine açılır).
 */
export async function ChartShelves({ searchParams }: { searchParams: SearchParams }) {
  const catalog = await unitCatalog(searchParams);
  if (!catalog.ok) return null;
  const lists = SHELVES.map((key) => ({
    key,
    items: rankChart(catalog.data.products, key).slice(0, SHELF_SIZES[key] ?? SHELF_SIZE),
  })).filter((list) => list.items.length > 0);
  if (lists.length === 0) return null;
  const covers = await chartCovers(lists.flatMap((list) => list.items));
  const icons = await withLogoIcons(covers);
  // Aynı ürün birden çok rafta olabilir; ikon geçiş adı sayfada tekil olmalı, ilk rafta kalır.
  const claimed = new Set<string>();
  const shelves = lists.map(({ key, items }) => {
    const morphIds = new Set(items.filter((product) => !claimed.has(product.id)).map((p) => p.id));
    morphIds.forEach((id) => claimed.add(id));
    return { key, items, morphIds };
  });

  return (
    <div className={styles.shelves} data-shelf-group>
      {shelves.map(({ key, items, morphIds }) => (
        <div key={key} data-shelf-item>
          <ChartShelf
            chart={key}
            products={items}
            covers={covers}
            icons={icons}
            morphIds={morphIds}
          />
          {/* Sıradaki rafın yerini ölçer: raf yığınının küçülmesi buna bağlıdır (HomeCollections.module.css). */}
          <span data-shelf-mark aria-hidden />
        </div>
      ))}
    </div>
  );
}

/**
 * Tek liste rafı, listeye göre biçim: Yeni çıkanlar büyük kartlar (kapak + özet), En çok ziyaret edilenler
 * numaralı sıra (iki sütun), Son güncellenenler güncelleme tarihli ikon satırları.
 */
export function ChartShelf({
  chart,
  products,
  covers,
  icons,
  morphIds,
}: {
  chart: ChartKey;
  products: readonly CatalogProduct[];
  covers: ReadonlyMap<string, string | null>;
  /** İkonlar (T-156): logo varsa logo, yoksa kapak. Verilmezse ikonlar kapaktan çizilir. */
  icons?: ReadonlyMap<string, string | null>;
  /** İkonu ürün sayfasına dönüşecek ürünler; verilmezse hepsi. */
  morphIds?: ReadonlySet<string>;
}) {
  const id = `chart-shelf-${chart}`;
  const cover = (product: CatalogProduct) => covers.get(product.id) ?? null;
  const iconMap = icons ?? covers;
  const icon = (product: CatalogProduct) => iconMap.get(product.id) ?? null;
  const morph = (product: CatalogProduct) => !morphIds || morphIds.has(product.id);
  let body: ReactNode;
  if (chart === "yeni") {
    body = (
      <WheelStrip className={styles.tiles}>
        {products.map((product, index) => (
          <li key={product.id} style={{ "--i": Math.min(index, 6) } as CSSProperties}>
            <ProductPeek
              product={{
                slug: product.slug,
                name: product.name,
                summary: product.summary,
                category: product.category,
                maturity: product.maturity,
                cover: cover(product),
                icon: icon(product),
                // Katalog okunamayan sayacı 0 verir; 0 "görüntülenmedi" demek olmayabilir, yazılmaz.
                views: product.views30d || undefined,
              }}
            >
              <ProductTile
                product={product}
                coverUrl={cover(product)}
                iconUrl={icon(product)}
                morph={morph(product)}
              />
            </ProductPeek>
          </li>
        ))}
      </WheelStrip>
    );
  } else if (chart === "bakilan") {
    body = <TopChart products={products} chart={chart} covers={iconMap} morphIds={morphIds} />;
  } else {
    body = (
      <WheelStrip className={styles.strip}>
        {products.map((product, index) => (
          <li key={product.id} style={{ "--i": Math.min(index, 6) } as CSSProperties}>
            <Link href={`/showcase/${product.slug}`} prefetch={false} className={styles.item}>
              <AppIcon
                name={product.name}
                coverUrl={icon(product)}
                transitionName={morph(product) ? `icon-${product.slug}` : undefined}
              />
              <span className={styles.text}>
                <span className={styles.name}>{product.name}</span>
                <span className={styles.meta}>
                  {product.updatedAt
                    ? `Güncellendi ${formatDate(product.updatedAt)}`
                    : product.category}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </WheelStrip>
    );
  }
  return (
    <section aria-labelledby={id} className={styles.shelf} data-shelf>
      <ShelfHeader id={id} title={CHARTS[chart]} href={chartHref(chart)} />
      {body}
    </section>
  );
}

/** Başlık bağlantısı "Başlık ›" (listeye gider). */
function ShelfHeader({ id, title, href }: { id: string; title: string; href: string }) {
  return (
    <div className={styles.header}>
      <h2 id={id}>
        <Link href={href} className={styles.header_link}>
          {title}
          <ChevronRight size={22} strokeWidth={2.5} aria-hidden />
        </Link>
      </h2>
    </div>
  );
}
