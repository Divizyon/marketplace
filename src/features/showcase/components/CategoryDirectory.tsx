import Link from "next/link";
import { createElement, type CSSProperties } from "react";
import { CoverImage } from "@/shared/product-card/CoverImage";
import { categoryIcon, initialOf, toneOf } from "@/shared/ui/CategoryGlyph";
import { category_href } from "@/shared/ui/category-href";
import tone from "@/shared/ui/tone.module.css";
import styles from "./CategoryDirectory.module.css";

export type DirectoryCategory = { value: string; label: string; count: number };

// Kategori adındaki kelimeye göre kart görseli (public/categories). Eşleşme CategoryGlyph gibi:
// anahtar bir kelimenin başıyla eşleşir. Görseli olmayan kategori ton zeminde ikonla çizilir.
const ART: [string, string][] = [
  ["yapay", "yapay"],
  ["blockchain", "blockchain"],
  ["blokzincir", "blockchain"],
  ["web", "web"],
  ["mobil", "mobil"],
  ["araç", "arac"],
  ["kütüphane", "arac"],
  ["diğer", "diger"],
];

function artOf(label: string): string | null {
  const words = label.toLocaleLowerCase("tr-TR").split(/[^\p{L}\p{N}]+/u);
  const file = ART.find(([key]) => words.some((word) => word.startsWith(key)))?.[1];
  return file ? `/categories/${file}.jpg` : null;
}

function CategoryArt({ label }: { label: string }) {
  const icon = categoryIcon(label);
  const fallback = (
    <span aria-hidden data-tone={toneOf(label)} className={`${styles.art} ${tone.tone}`}>
      {icon
        ? createElement(icon, { className: styles.art_icon, strokeWidth: 1.6 })
        : initialOf(label)}
    </span>
  );
  const src = artOf(label);
  return src ? <CoverImage src={src} className={styles.art} fallback={fallback} /> : fallback;
}

/**
 * Kategoriler ekranı (DESIGN.md · Kategoriler): App Store kategori kartları gibi; görsel önde,
 * sol altta yalnız kategori adı. Masaüstünde 4, ortada 3, mobilde 2 sütun. Kart vitrini o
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
          <Link href={category_href(category.value)} className={styles.tile}>
            <CategoryArt label={category.label} />
            {/* Görselin içinde ad yazılıdır: ad yalnız ekran okuyucu için kalır. */}
            {artOf(category.label) ? (
              <span className="visually_hidden">{category.label}</span>
            ) : (
              <>
                <span className={styles.shade} aria-hidden />
                <span className={styles.name}>{category.label}</span>
              </>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Yükleniyor: kartların yerinde aynı ölçüde iskelet. */
export function CategoryDirectorySkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="visually_hidden">Kategoriler yükleniyor…</span>
      <ul className={styles.list} aria-hidden>
        {Array.from({ length: 8 }, (_, index) => (
          <li key={index} className={styles.skeleton} />
        ))}
      </ul>
    </div>
  );
}
