import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { AppIcon } from "@/shared/product-card/AppIcon";
import { buttonClass } from "@/shared/ui/Button";
import { CHARTS, chartCovers, isChartKey, loadCatalog, rankChart } from "../catalog";
import { chartHref } from "../top-chart-href";
import styles from "./PersonalShelves.module.css";

/** Vitrinde gösterilen listeler, bu sırayla. Katalogda tanımlı olmayan liste atlanır. */
const SHELVES = ["yeni", "bakilan", "secilen", "guncel"].filter(isChartKey);
const SHELF_SIZE = 8;

/**
 * Vitrin rafları (uygulama mağazası düzeni): her top liste için ilk ürünlerin yatay şeridi ve
 * "Tümünü gör". Boş liste çizilmez; katalog okunamazsa raflar sessizce düşer (vitrin yine açılır).
 */
export async function ChartShelves() {
  const catalog = await loadCatalog();
  if (!catalog.ok) return null;
  const lists = SHELVES.map((key) => ({
    key,
    items: rankChart(catalog.data.products, key).slice(0, SHELF_SIZE),
  })).filter((list) => list.items.length > 0);
  if (lists.length === 0) return null;
  const covers = await chartCovers(lists.flatMap((list) => list.items));

  return (
    <div className={styles.shelves}>
      {lists.map(({ key, items }) => {
        const id = `chart-shelf-${key}`;
        const href = chartHref(key);
        return (
          <section key={key} aria-labelledby={id} className={styles.shelf}>
            <div className={styles.header}>
              <h2 id={id}>
                <Link href={href} className={styles.header_link}>
                  {CHARTS[key]}
                  <ChevronRight size={22} strokeWidth={2.5} aria-hidden />
                </Link>
              </h2>
              <Link
                href={href}
                className={buttonClass({ variant: "text" })}
                aria-label={`Tümünü gör: ${CHARTS[key]}`}
              >
                Tümünü gör
              </Link>
            </div>
            <ul className={styles.strip}>
              {items.map((product, index) => (
                <li key={product.id} style={{ "--i": Math.min(index, 6) } as CSSProperties}>
                  <Link href={`/showcase/${product.slug}`} className={styles.item}>
                    <AppIcon
                      name={product.name}
                      coverUrl={covers.has(product.id) ? covers.get(product.id) : undefined}
                      size="md"
                    />
                    <span className={styles.text}>
                      <span className={styles.name}>{product.name}</span>
                      <span className={styles.meta}>{product.category || product.summary}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
