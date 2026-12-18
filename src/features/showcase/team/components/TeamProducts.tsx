import Link from "next/link";
import type { CSSProperties } from "react";
import badge from "@/shared/ui/badge.module.css";
import { buttonClass } from "@/shared/ui/Button";
import layout from "@/shared/ui/layout.module.css";
import { Pagination } from "../../components/Pagination";
import { ProductCard } from "../../components/ProductCard";
import { filter_periods, team_href } from "../links";
import type { TeamPeriod, TeamProductPage, TeamQuery } from "../types";
import styles from "./TeamProducts.module.css";

type Props = {
  slug: string;
  query: TeamQuery;
  periods: readonly TeamPeriod[];
  page: TeamProductPage;
};

/**
 * Ekibin ürünleri (AC-7.3.1-02): Yayında olanlar en yeni üstte, arşivlenenler sonda "Arşiv"
 * rozetiyle. Dönem filtresi ve sayfa adrestedir; bağlantılar düz `<a href>`dir, betik kapalıyken de
 * çalışır. Dönemi olmayan ürün dönem filtresinde görünmez.
 */
export function TeamProducts({ slug, query, periods, page }: Props) {
  const options = filter_periods(periods);
  const href = (number: number) => team_href(slug, { ...query, page: number });

  return (
    <section aria-labelledby="team-products-title" className={layout.stack}>
      <h2 id="team-products-title" className={styles.title}>
        Ürünler
      </h2>
      {options.length > 0 ? (
        <nav aria-label="Dönem filtresi" className={styles.filters}>
          <FilterLink href={team_href(slug)} active={query.period === null}>
            Tümü
          </FilterLink>
          {options.map(({ id, name, product_count }) => (
            <FilterLink
              key={id}
              href={team_href(slug, { period: id, page: 1 })}
              active={query.period === id}
            >
              {`${name} (${product_count})`}
            </FilterLink>
          ))}
        </nav>
      ) : null}
      {page.products.length > 0 ? (
        <ul className={styles.grid}>
          {page.products.map(({ archived, cover_url, period, ...product }, index) => (
            <li
              key={product.id}
              className={styles.item}
              style={{ "--i": Math.min(index, 6) } as CSSProperties}
            >
              <ProductCard
                product={product}
                coverUrl={cover_url}
                period={period?.href ? { name: period.name, href: period.href } : undefined}
              />
              {archived ? (
                <p className={styles.archived}>
                  <span className={badge.badge}>Arşiv</span>
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <div className={layout.stack}>
          <p className={layout.muted} role="status">
            Bu sayfada ürün yok.
          </p>
          <div>
            <Link href={href(1)} scroll={false} className={buttonClass({ variant: "text" })}>
              İlk sayfaya dön
            </Link>
          </div>
        </div>
      )}
      {page.products.length > 0 ? (
        <Pagination
          page={query.page}
          previousHref={query.page > 1 ? href(query.page - 1) : null}
          nextHref={page.has_next_page ? href(query.page + 1) : null}
        />
      ) : null}
    </section>
  );
}

function FilterLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: string;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={styles.filter}
    >
      {children}
    </Link>
  );
}
