import Link from "next/link";
import type { CSSProperties } from "react";
import { AppIcon } from "@/shared/product-card/AppIcon";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import { category_label } from "../other-category";
import type { ShowcaseProduct } from "../types";
import { ProductCover } from "./ProductCover";
import { PAGE_SIZE, ProductPages } from "./ProductPages";
import { ProductPeek } from "./ProductPeek";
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

/** Sayfalı grupta satırın yeri: 3, 2 ve 1 sütunlu düzen için sütun ve satır; soldan sağa dizilir. */
function page_place(index: number) {
  const place = (cols: number) => {
    const within = index % PAGE_SIZE;
    return {
      [`--c${cols}`]: Math.floor(index / PAGE_SIZE) * cols + (within % cols) + 1,
      [`--r${cols}`]: Math.floor(within / cols) + 1,
    };
  };
  return { ...place(3), ...place(2), ...place(1) };
}

/**
 * Vitrin ve kategori sayfasının listeleme kartları (DESIGN.md · Listeleme kartı): olgunluğa göre
 * küçük bölümler; kartta kapak, ikon, ad, özet, kategori, olgunluk rozeti, görüntülenme ve
 * "İncele". Kartın tamamı ürün sayfasını açar; içinde tıklanabilir başka öğe yoktur.
 */
export function CategoryRows({
  products,
  covers,
  icons,
  categoryLabels,
  views,
  morph = true,
  idPrefix = "",
  headingLevel = 3,
  sortByViews = false,
  paged = false,
}: {
  products: readonly ShowcaseProduct[];
  /** Kapaklar; haritada olmayan ya da `null` olan üründe ton zemininde baş harf çizilir. */
  covers?: ReadonlyMap<string, string | null>;
  /** İkonlar (T-156): logo varsa logo, yoksa kapak. Kapakla aynıysa ikon çizilmez. */
  icons?: ReadonlyMap<string, string | null>;
  /** Son 30 günün görüntülenmesi (T-140); verilmezse göz ikonu çizilmez. */
  views?: ReadonlyMap<string, number> | null;
  /** Kategori kodu → görünen ad (satırda ham kod yerine); bilinmeyen kod için “Diğer” gösterilir. */
  categoryLabels: ReadonlyMap<string, string>;
  /** false: ikon geçiş adı taşımaz (aynı ürün sayfada başka rafta da varsa; ad tekil olmalı). */
  morph?: boolean;
  /** Grup başlığı kimliklerinin öneki: aynı sayfada birden çok liste varsa (dönem bölümleri) tekil kalsın. */
  idPrefix?: string;
  /** Grup başlığının seviyesi; dönem bölümünde başlık h3 olduğu için gruplar h4'tür. */
  headingLevel?: 3 | 4;
  /**
   * true: her grup son 30 günün görüntülenmesine göre sıralanır (dönem bölümleri). Eşitlikte ve
   * görüntülenme okunamadığında gelen sıra (en yeni önce) korunur. Sayfalı listede kullanılmaz: sıra yalnız o sayfayı kapsardı.
   */
  sortByViews?: boolean;
  /** true: grup 6 ürünlük yatay sayfalara bölünür (dönem bölümleri). */
  paged?: boolean;
}) {
  const Heading = headingLevel === 4 ? "h4" : "h3";
  const labelOf = (product: ShowcaseProduct) =>
    category_label(product.category, categoryLabels.get(product.category));
  const ordered =
    sortByViews && views
      ? [...products].sort((a, b) => (views.get(b.id) ?? 0) - (views.get(a.id) ?? 0))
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
        const head = (
          <div className={styles.head}>
            <Heading id={id} className={styles.title}>
              {title}
            </Heading>
            {note ? <p className={styles.note}>{note}</p> : null}
          </div>
        );
        const cards = items.map((product, index) => (
          <li
            key={product.id}
            className={styles.item}
            style={
              {
                "--i": Math.min(index + g * 3, 10),
                ...(paged ? page_place(index) : null),
              } as CSSProperties
            }
          >
            <ProductPeek
              product={{
                ...product,
                category: labelOf(product),
                cover: covers?.get(product.id) ?? null,
                icon: icons?.get(product.id) ?? null,
                views: views ? (views.get(product.id) ?? 0) : undefined,
              }}
            >
              <Link
                href={`/showcase/${product.slug}`}
                prefetch={false}
                className={styles.card}
                data-product-card=""
                aria-label={`${product.name}, ${labelOf(product)}${product.maturity === "beta" ? ", Beta" : ""}${views ? `, son 30 günde ${views.get(product.id) ?? 0} ziyaret` : ""}: ürünü incele`}
              >
                <span className={styles.frame} data-card-cover="">
                  <ProductCover
                    name={product.name}
                    src={covers?.get(product.id)}
                    className={styles.cover}
                  />
                </span>
                <span className={styles.body}>
                  {icons?.get(product.id) && icons.get(product.id) !== covers?.get(product.id) ? (
                    <AppIcon
                      name={product.name}
                      coverUrl={icons.get(product.id)}
                      size="sm"
                      transitionName={morph ? `icon-${product.slug}` : undefined}
                    />
                  ) : null}
                  <span className={styles.text}>
                    <span className={styles.name}>{product.name}</span>
                    <span className={styles.category}>{labelOf(product)}</span>
                  </span>
                </span>
                {product.summary ? <span className={styles.summary}>{product.summary}</span> : null}
                <span className={styles.footer}>
                  {product.maturity ? (
                    <span className={styles.maturity}>{MATURITY_LABELS[product.maturity]}</span>
                  ) : null}
                  {views ? <ViewCount count={views.get(product.id) ?? 0} /> : null}
                  <span className={styles.action}>İncele</span>
                </span>
              </Link>
            </ProductPeek>
          </li>
        ));
        return (
          <section key={id} aria-labelledby={id} className={styles.group}>
            {paged ? (
              <ProductPages
                key={`${items.length}-${items[0].id}`}
                title={title}
                head={head}
                count={items.length}
              >
                {cards}
              </ProductPages>
            ) : (
              <>
                {head}
                <ul className={styles.grid}>{cards}</ul>
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
