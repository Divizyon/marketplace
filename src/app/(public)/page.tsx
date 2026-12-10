import { Suspense } from "react";
import { ProductGrid } from "@/features/showcase/components/ProductGrid";
import layout from "@/shared/ui/layout.module.css";
import styles from "./page.module.css";

/**
 * SAYFA KALIBI: app/ incedir — yalnızca route, layout, metadata (AGENTS.md · Klasör yapısı).
 * İş mantığı ve veri çekme feature'dadır. Veri okuyan bileşen kendi <Suspense> sınırındadır.
 * Build sırasında veri çekilmez: ProductGrid istek anında çalışır (AGENTS.md · Mimari ve güvenlik).
 * Filtre ve sıralama adresten okunur; searchParams Promise olarak Suspense içine iletilir (B-06).
 */
export default function ShowcasePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return (
    <div className={layout.stack_loose}>
      {/* Hero yalnızca masaüstünde; mobilde sayfa doğrudan ürünlerle açılır (DESIGN.md · Kırılma noktası). */}
      <header className={styles.hero}>
        <h1>Vitrin</h1>
        <p className={layout.lead}>021 x Divizyon ürün vitrini</p>
      </header>
      {/* Betik çalışmadığında React akışla gelen vitrin içeriğini kendi taşıyamaz. */}
      <noscript>
        <style>{`
          div[hidden]:has(> [data-showcase-content]) { display: contents !important; }
          body:has([data-showcase-content]) [data-showcase-loading] { display: none; }
        `}</style>
      </noscript>
      <Suspense
        fallback={
          <div className={styles.loading} role="status" aria-busy="true" data-showcase-loading>
            <span className="visually_hidden">Ürünler yükleniyor…</span>
            <div className={styles.skeleton_bar} aria-hidden="true" />
            <div className={styles.skeleton_grid} aria-hidden="true">
              {Array.from({ length: 8 }, (_, index) => (
                <div key={index} className={styles.skeleton_card} />
              ))}
            </div>
          </div>
        }
      >
        <ProductGrid searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
