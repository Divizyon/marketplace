"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { buttonClass } from "@/shared/ui/Button";
import panel from "@/shared/ui/panel.module.css";
import { useDisclosure } from "@/shared/ui/useDisclosure";
import type { FilterOption } from "../types";
import styles from "./CategoryPanel.module.css";

/** Seçilen kategoride sayfa ürün listesine kayar (DESIGN.md · Kategori paneli). */
export const PRODUCTS_ANCHOR = "urunler";

/**
 * "Kategoriler" butonu ve açılır paneli. Kategori seçilince panel kapanır ve vitrin o kategoriyle
 * filtrelenir (`?category=`). Esc, dışarı tıklama ve butona tekrar basma paneli kapatır.
 */
export function CategoryPanel({ categories }: { categories: FilterOption[] }) {
  const { close, rootRef, buttonProps, panelProps } = useDisclosure();
  const pathname = usePathname();
  const params = useSearchParams();
  const selected = pathname === "/" ? params.getAll("category") : [];

  return (
    <div ref={rootRef} className={styles.root}>
      <button {...buttonProps} className={styles.trigger}>
        Kategoriler
      </button>
      <div {...panelProps} className={panel.panel}>
        <div className={panel.header}>
          <h2 className={panel.title}>Kategoriler</h2>
          <Link
            href={`/#${PRODUCTS_ANCHOR}`}
            className={buttonClass({ variant: "text", className: styles.all })}
            onClick={() => close()}
          >
            Tümünü göster
          </Link>
        </div>
        {categories.length === 0 ? (
          <p className={styles.empty}>Kategoriler şu an yüklenemiyor.</p>
        ) : (
          <ul className={styles.grid}>
            {categories.map((category) => {
              const current = selected.length === 1 && selected[0] === category.value;
              return (
                <li key={category.value}>
                  <Link
                    href={`/?${new URLSearchParams({ category: category.value })}#${PRODUCTS_ANCHOR}`}
                    className={styles.card}
                    aria-current={current ? "page" : undefined}
                    onClick={() => close()}
                  >
                    {category.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Kategori okunurken ya da betik yokken: vitrine giden düz bağlantı görünümü. */
export function CategoryMenuFallback() {
  return (
    <div className={styles.root}>
      <Link href={`/#${PRODUCTS_ANCHOR}`} className={styles.trigger}>
        Kategoriler
      </Link>
    </div>
  );
}
