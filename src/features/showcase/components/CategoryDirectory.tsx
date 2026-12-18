import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { CategoryGlyph } from "@/shared/ui/CategoryGlyph";
import { category_href } from "@/shared/ui/category-href";
import styles from "./CategoryDirectory.module.css";

export type DirectoryCategory = { value: string; label: string; count: number };

/**
 * Kategoriler ekranı (DESIGN.md · Kategoriler): ikon, ad, ürün sayısı ve chevron'lu satırlar;
 * satırlar arasında ikondan sonra başlayan kıl çizgisi. Masaüstünde 2-3 sütun. Satır vitrini o
 * kategoriyle süzer. Sözlük sırası korunur.
 */
export function CategoryDirectory({ categories }: { categories: readonly DirectoryCategory[] }) {
  if (categories.length === 0) {
    return <p className={styles.empty}>Henüz kategori tanımlanmadı.</p>;
  }
  return (
    <ul role="list" className={styles.list}>
      {categories.map((category, index) => (
        <li key={category.value} style={{ "--i": Math.min(index, 12) } as CSSProperties}>
          <Link href={category_href(category.value)} className={styles.row}>
            <CategoryGlyph label={category.label} className={styles.glyph} />
            <span className={styles.text}>
              <span className={styles.name}>{category.label}</span>
              <span className={styles.count}>
                {category.count > 0 ? `${category.count} ürün` : "Henüz ürün yok"}
              </span>
            </span>
            <ChevronRight className={styles.chevron} size={20} strokeWidth={2.25} aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Yükleniyor: satırların yerinde aynı ölçüde iskelet. */
export function CategoryDirectorySkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="visually_hidden">Kategoriler yükleniyor…</span>
      <ul className={styles.list} aria-hidden>
        {Array.from({ length: 9 }, (_, index) => (
          <li key={index} className={styles.skeleton}>
            <span className={styles.skeleton_glyph} />
            <span className={styles.skeleton_line} />
          </li>
        ))}
      </ul>
    </div>
  );
}
