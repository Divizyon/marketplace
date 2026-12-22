import Link from "next/link";
import { createElement, type CSSProperties } from "react";
import { CoverImage } from "@/shared/product-card/CoverImage";
import { categoryIcon, initialOf, toneOf } from "@/shared/ui/CategoryGlyph";
import { category_href } from "@/shared/ui/category-href";
import tone from "@/shared/ui/tone.module.css";
import { groupByUnit, type UnitCode } from "@/shared/units/units";
import styles from "./CategoryDirectory.module.css";
import { CategoryUnits } from "./CategoryUnits";
import units from "./CategoryUnits.module.css";

export type DirectoryCategory = {
  value: string;
  label: string;
  count: number;
  /** Kategorinin birimi (T-145); kartlar birim sekmelerine ayrılır. */
  unit?: string | null;
};

// Kategori adındaki kelimeye göre kart görseli (public/categories). Eşleşme CategoryGlyph gibi:
// anahtar bir kelimenin başıyla eşleşir. Görseli olmayan kategori ton zeminde ikonla çizilir.
// "Diğer" görseli birime göre seçilir (T-145): Yazılım `diger`, diğerleri DIGER_ART'ta.
const ART: [string, string][] = [
  ["yapay", "yapay"],
  ["web", "web"],
  ["mobil", "mobil"],
  ["araç", "arac"],
  ["kütüphane", "arac"],
  ["diğer", "diger"],
  ["stop", "stop"],
  ["hareketli", "hareketli"],
  ["grafik", "grafik"],
  ["karakter", "karakter"],
  ["yapım", "onyapim"],
  ["modelleme", "modelleme"],
  ["3d", "3d"],
  ["2d", "2d"],
  ["interaktif", "interaktif"],
  ["dijital", "dijital"],
  ["fotoğraf", "fotograf"],
  ["sosyal", "sosyal"],
  ["ses", "ses"],
  ["video", "video"],
  ["oyun", "oyun"],
];

const DIGER_ART: Record<string, string> = {
  animasyon: "diger-animasyon",
  yeni_medya: "diger-yeni-medya",
};

/** Web kartı çerçevesiyle ilk bakışta ayrılır (22 Ara revize notu 15). */
const WEB_ART = "/categories/web.jpg";

function artOf(label: string, unit?: string | null): string | null {
  const words = label.toLocaleLowerCase("tr-TR").split(/[^\p{L}\p{N}]+/u);
  const file = ART.find(([key]) => words.some((word) => word.startsWith(key)))?.[1];
  const name = file === "diger" && unit ? (DIGER_ART[unit] ?? file) : file;
  return name ? `/categories/${name}.jpg` : null;
}

function CategoryArt({ label, unit }: { label: string; unit?: string | null }) {
  const icon = categoryIcon(label);
  const fallback = (
    <span aria-hidden data-tone={toneOf(label)} className={`${styles.art} ${tone.tone}`}>
      {icon
        ? createElement(icon, { className: styles.art_icon, strokeWidth: 1.6 })
        : initialOf(label)}
    </span>
  );
  const src = artOf(label, unit);
  return src ? <CoverImage src={src} className={styles.art} fallback={fallback} /> : fallback;
}

/**
 * Kategoriler ekranı (DESIGN.md · Kategoriler): dış kartın içinde yazısız kare
 * görsel, altında kategori adı ve ürün sayısı (T-184). Masaüstünde 4, ortada 3, mobilde 2 sütun. Kart vitrini o
 * kategoriyle süzer. Sözlük sırası korunur. Her birim ayrı sekmedir (CategoryUnits); birimsiz sözlükte
 * (migration öncesi) sekmesiz tek liste kalır.
 */
export function CategoryDirectory({
  categories,
  unit = null,
}: {
  categories: readonly DirectoryCategory[];
  /** Adreste sekme yoksa açılacak birim. */
  unit?: UnitCode | null;
}) {
  if (categories.length === 0) {
    return <p className={styles.empty}>Henüz kategori tanımlanmadı.</p>;
  }
  const groups = groupByUnit(categories.map((c) => ({ ...c, unit: c.unit ?? null })));
  const tabs = groups.flatMap(({ unit, label, items }) =>
    unit && label ? [{ unit, label, content: <Tiles categories={items} /> }] : [],
  );
  const rest = groups.find((group) => group.unit === null);
  const restTiles = rest ? <Tiles categories={rest.items} /> : null;
  if (tabs.length === 0) return restTiles;
  return <CategoryUnits unit={unit} groups={tabs} rest={restTiles} />;
}

function Tiles({ categories }: { categories: readonly DirectoryCategory[] }) {
  return (
    <ul role="list" className={styles.list}>
      {categories.map((category, index) => (
        <li key={category.value} style={{ "--i": Math.min(index, 12) } as CSSProperties}>
          <Link
            href={category_href(category.value)}
            className={styles.tile}
            data-framed={artOf(category.label) === WEB_ART ? "" : undefined}
          >
            <span className={styles.frame}>
              <CategoryArt label={category.label} unit={category.unit} />
            </span>
            <span className={styles.label}>
              <span className={styles.name}>{category.label}</span>{" "}
              <span className={styles.count}>
                {category.count > 0 ? `${category.count} ürün` : "Henüz ürün yok"}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Yükleniyor: sekme çubuğunun ve kartların yerinde aynı ölçüde iskelet. */
export function CategoryDirectorySkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="visually_hidden">Kategoriler yükleniyor…</span>
      <div className={units.root} aria-hidden>
        <div className={units.bar}>
          <div className={`${units.track} ${units.track_skeleton}`} />
        </div>
        <div className={units.panels}>
          <ul className={styles.list}>
            {Array.from({ length: 8 }, (_, index) => (
              <li key={index} className={styles.tile}>
                <span className={`${styles.frame} ${styles.skeleton}`} />
                <span className={styles.label}>
                  <span className={styles.name}>&nbsp;</span>
                  <span className={styles.count}>&nbsp;</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
