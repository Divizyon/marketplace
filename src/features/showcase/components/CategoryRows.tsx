import Link from "next/link";
import type { CSSProperties } from "react";
import { AppIcon } from "@/shared/product-card/AppIcon";
import type { Maturity } from "@/shared/product-status";
import type { ShowcaseProduct } from "../types";
import { ViewCount } from "./ViewCount";
import styles from "./CategoryRows.module.css";

/** Kategori sayfasının küçük bölümleri: olgunluğa göre, bu sırayla. */
const GROUPS: { maturity: Maturity | null; title: string; note?: string }[] = [
  { maturity: "live", title: "Yayında olanlar", note: "Kullanıma açık ürünler" },
  {
    maturity: "beta",
    title: "Beta sürümündekiler",
    note: "Geliştirmesi süren, denenebilir ürünler",
  },
  { maturity: "demo", title: "Demolar", note: "Fikri gösteren ilk sürümler" },
  { maturity: "discontinued", title: "Durdurulanlar", note: "Geliştirmesi durmuş ürünler" },
  { maturity: null, title: "Diğerleri" },
];
const KNOWN = new Set(GROUPS.map((group) => group.maturity));

/**
 * Vitrin ve kategori sayfasının uygulama satırları (DESIGN.md · Uygulama satırları): olgunluğa göre küçük
 * bölümler, her bölümde ikon, ad, tür (ve betaysa "Beta") ile "İncele". Satırın tamamı ürün
 * sayfasını açar; satırda tıklanabilir başka öğe yoktur.
 */
export function CategoryRows({
  products,
  covers,
  categoryLabels,
  views,
  morph = true,
  idPrefix = "",
  headingLevel = 3,
  ranked = false,
}: {
  products: readonly ShowcaseProduct[];
  covers?: ReadonlyMap<string, string | null>;
  /** Son 30 günün görüntülenmesi (T-140); verilmezse göz ikonu çizilmez. */
  views?: ReadonlyMap<string, number> | null;
  /** Kategori kodu → görünen ad (satırda ham kod yerine); bilinmeyen kod olduğu gibi yazılır. */
  categoryLabels: ReadonlyMap<string, string>;
  /** false: ikon geçiş adı taşımaz (aynı ürün sayfada başka rafta da varsa; ad tekil olmalı). */
  morph?: boolean;
  /** Grup başlığı kimliklerinin öneki: aynı sayfada birden çok liste varsa (dönem bölümleri) tekil kalsın. */
  idPrefix?: string;
  /** Grup başlığının seviyesi; dönem bölümünde başlık h3 olduğu için gruplar h4'tür. */
  headingLevel?: 3 | 4;
  /**
   * true: her grup son 30 günün görüntülenmesine göre sıralanır ve numaralanır (dönem bölümleri).
   * Eşitlikte gelen sıra (en yeni önce) korunur; görüntülenme okunamadıysa sıra ve numara yoktur.
   * Sayfalı listede kullanılmaz: sıra yalnız o sayfayı kapsardı.
   */
  ranked?: boolean;
}) {
  const Heading = headingLevel === 4 ? "h4" : "h3";
  const labelOf = (product: ShowcaseProduct) =>
    categoryLabels.get(product.category) ?? product.category;
  const rankBy = ranked && views ? views : null;
  const ordered = rankBy
    ? [...products].sort((a, b) => (rankBy.get(b.id) ?? 0) - (rankBy.get(a.id) ?? 0))
    : products;
  // Bilinmeyen olgunluk "Diğerleri"ne düşer: hiçbir ürün kaybolmaz.
  const groups = GROUPS.map((group) => ({
    ...group,
    items: ordered.filter((p) =>
      group.maturity === null
        ? !KNOWN.has(p.maturity) || p.maturity === null
        : p.maturity === group.maturity,
    ),
  })).filter((group) => group.items.length > 0);

  return (
    <div className={styles.groups}>
      {groups.map(({ maturity, title, note, items }, g) => {
        const id = `${idPrefix}category-group-${maturity ?? "none"}`;
        return (
          <section key={id} aria-labelledby={id} className={styles.group}>
            <div className={styles.head}>
              <Heading id={id} className={styles.title}>
                {title}
              </Heading>
              {note ? <p className={styles.note}>{note}</p> : null}
            </div>
            <ul className={styles.grid}>
              {items.map((product, index) => (
                <li
                  key={product.id}
                  style={{ "--i": Math.min(index + g * 3, 10) } as CSSProperties}
                >
                  <Link
                    href={`/showcase/${product.slug}`}
                    prefetch={false}
                    className={styles.row}
                    aria-label={`${rankBy ? `${index + 1}. sırada, ` : ""}${product.name}, ${labelOf(product)}${product.maturity === "beta" ? ", Beta" : ""}${views ? `, son 30 günde ${views.get(product.id) ?? 0} görüntülenme` : ""}: ürünü incele`}
                  >
                    {rankBy ? (
                      <span
                        className={styles.rank}
                        data-rank=""
                        data-top={index < 3 ? "" : undefined}
                        aria-hidden
                      >
                        {index + 1}
                      </span>
                    ) : null}
                    <AppIcon
                      name={product.name}
                      coverUrl={covers ? (covers.get(product.id) ?? null) : undefined}
                      size="md"
                      transitionName={morph ? `icon-${product.slug}` : undefined}
                    />
                    <span className={styles.text}>
                      <span className={styles.name}>{product.name}</span>
                      <span className={styles.meta}>
                        <span className={styles.category}>{labelOf(product)}</span>
                        {product.maturity === "beta" ? (
                          <span className={styles.beta}>Beta</span>
                        ) : null}
                        {views ? <ViewCount count={views.get(product.id) ?? 0} /> : null}
                      </span>
                    </span>
                    <span className={styles.action}>İncele</span>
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
